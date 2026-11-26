"""Ajoute à un CSV local les tokens et le coût équivalent API de la session Claude Code.

Appelé par hooks/stop.sh avec le JSON du hook Stop sur stdin. Adapté de conspicio-ok/context (claude/hooks/token-usage.py), avec l'accord de l'auteur.
CSV par machine (non versionné) : ~/.local/state/claude-token-usage/usage.csv
Coût = équivalent tarif API public, pas une facture (abonnement = forfait).
"""
import csv
import glob
import json
import os
import sys
import time
from datetime import datetime

STATE_DIR = os.path.expanduser("~/.local/state/claude-token-usage")
CSV_PATH = os.path.join(STATE_DIR, "usage.csv")
HAIKU_LONG_PROMPT_THRESHOLD = 100_000

# $/MTok, vérifiés le 2026-11-26 (skill claude-api, cache du 2026-11-03) : écriture cache 5 min = 1,25×, 1 h = 2× l'input.
# shortcut: grille figée, un modèle absent donne un coût vide — mettre à jour à chaque nouveau modèle.
PRICES_PER_MTOK = {
	"claude-fable-5-2":      {"input": 8.00, "output": 40.00, "cache_write_5m": 10.00, "cache_write_1h": 16.00, "cache_read": 0.20},
	"claude-fable-5-1":      {"input": 10.00, "output": 50.00, "cache_write_5m": 12.50, "cache_write_1h": 20.00, "cache_read": 0.25},
	"claude-opus-5-5":       {"input": 4.00, "output": 20.00, "cache_write_5m": 5.00, "cache_write_1h": 8.00, "cache_read": 0.20},
	"claude-sonnet-5-5":     {"input": 2.00, "output": 10.00, "cache_write_5m": 2.50, "cache_write_1h": 4.00, "cache_read": 0.10},
	"claude-haiku-5-5":      {"input": 0.10, "output": 0.50, "cache_write_5m": 0.125, "cache_write_1h": 0.20, "cache_read": 0.01},
	"claude-haiku-5-5-long": {"input": 0.50, "output": 2.50, "cache_write_5m": 0.625, "cache_write_1h": 1.00, "cache_read": 0.05},
}
FIELDS = ["date", "session", "model", "requests", "input", "cache_write_5m", "cache_write_1h", "cache_read", "output", "api_equiv_usd"]
TOKEN_KEYS = ["input", "cache_write_5m", "cache_write_1h", "cache_read", "output"]


def read_messages(paths):
	messages = {}
	for path in paths:
		try:
			with open(path, encoding="utf-8") as f:
				for line in f:
					try:
						entry = json.loads(line)
					except ValueError:
						continue
					if entry.get("type") != "assistant":
						continue
					message = entry.get("message") or {}
					if message.get("usage") and message.get("id"):
						messages[message["id"]] = (message.get("model", "unknown"), message["usage"])
		except OSError:
			continue
	return messages


def split_usage(usage):
	creation = usage.get("cache_creation") or {}
	write_5m = creation.get("ephemeral_5m_input_tokens")
	write_1h = creation.get("ephemeral_1h_input_tokens")
	if write_5m is None and write_1h is None:
		write_5m, write_1h = usage.get("cache_creation_input_tokens", 0), 0
	return {
		"input": usage.get("input_tokens", 0),
		"cache_write_5m": write_5m or 0,
		"cache_write_1h": write_1h or 0,
		"cache_read": usage.get("cache_read_input_tokens", 0),
		"output": usage.get("output_tokens", 0),
	}


def price_for(model, tokens, speed="standard"):
	rate_model = model
	if model == "claude-haiku-5-5" and sum(tokens[k] for k in TOKEN_KEYS if k != "output") > HAIKU_LONG_PROMPT_THRESHOLD:
		rate_model = "claude-haiku-5-5-long"
	rates = PRICES_PER_MTOK.get(rate_model)
	if rates is None:
		return None
	# Mode rapide (/fast) : 2× le tarif standard sur Opus 5.5 et Fable 5.2 ($8/$40 et $16/$80).
	multiplier = 2 if speed == "fast" else 1
	return multiplier * sum(tokens[k] * rates[k] for k in TOKEN_KEYS) / 1_000_000


def self_test():
	tokens = {"input": 1_000_000, "cache_write_5m": 0, "cache_write_1h": 0, "cache_read": 1_000_000, "output": 1_000_000}
	assert abs(price_for("claude-opus-5-5", tokens) - 24.20) < 1e-9
	assert abs(price_for("claude-haiku-5-5", tokens) - 3.05) < 1e-9
	assert price_for("claude-inconnu", tokens) is None
	assert abs(price_for("claude-opus-5-5", tokens, "fast") - 48.40) < 1e-9
	assert split_usage({"cache_creation_input_tokens": 7})["cache_write_5m"] == 7
	print("ok")


def main():
	payload = json.loads(sys.stdin.buffer.read().decode("utf-8"))
	session_id = payload.get("session_id")
	transcript = payload.get("transcript_path")
	if not session_id or not transcript:
		return
	base = os.path.splitext(transcript)[0]
	messages = read_messages([transcript] + sorted(glob.glob(os.path.join(base, "subagents", "agent-*.jsonl"))))

	os.makedirs(STATE_DIR, exist_ok=True)
	# purge des états de session > 30 jours (jamais usage.csv : extension différente)
	for old_state in glob.glob(os.path.join(STATE_DIR, "*.json")):
		try:
			if time.time() - os.path.getmtime(old_state) > 30 * 86400:
				os.remove(old_state)
		except OSError:
			pass
	state_path = os.path.join(STATE_DIR, session_id + ".json")
	try:
		with open(state_path, encoding="utf-8") as f:
			seen = set(json.load(f))
	except (OSError, ValueError):
		seen = set()
	new_ids = [i for i in messages if i not in seen]
	if not new_ids:
		return

	totals = {}
	for message_id in new_ids:
		model, usage = messages[message_id]
		tokens = split_usage(usage)
		row = totals.setdefault(model, {"requests": 0, "cost": 0.0, "priced": True, **{k: 0 for k in TOKEN_KEYS}})
		row["requests"] += 1
		for k in TOKEN_KEYS:
			row[k] += tokens[k]
		cost = price_for(model, tokens, usage.get("speed", "standard"))
		if cost is None:
			row["priced"] = False
		else:
			row["cost"] += cost

	write_header = not os.path.exists(CSV_PATH)
	now = datetime.now().isoformat(timespec="seconds")
	with open(CSV_PATH, "a", newline="", encoding="utf-8") as f:
		writer = csv.writer(f)
		if write_header:
			writer.writerow(FIELDS)
		for model, row in sorted(totals.items()):
			writer.writerow([now, session_id, model, row["requests"]] + [row[k] for k in TOKEN_KEYS] + [f"{row['cost']:.4f}" if row["priced"] else ""])

	with open(state_path, "w", encoding="utf-8") as f:
		json.dump(sorted(seen | set(new_ids)), f)


if __name__ == "__main__":
	self_test() if sys.argv[1:] == ["--self-test"] else main()
