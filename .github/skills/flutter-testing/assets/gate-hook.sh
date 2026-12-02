#!/usr/bin/env bash
# Gate de fim de sessão — hook "Stop" do Claude Code.
# Quando o agente tenta encerrar com Dart alterado e ainda não verificado, roda o gauntlet.
#
#   GAUNTLET_GATE=off      não faz nada
#   GAUNTLET_GATE=observe  (padrão) roda e registra o que bloquearia; não interfere
#   GAUNTLET_GATE=enforce  devolve a falha ao agente e impede o encerramento
#
# Comece em observe, leia .dart_tool/gauntlet-gate/gate.log, elimine os falsos
# positivos e só então passe para enforce.
#
# Saída de emergência: depois de GAUNTLET_GATE_MAX_BLOCKS bloqueios na mesma sessão o
# gate libera e registra. Gate que nunca solta prende o agente num laço sem fim; a
# parada seguinte é a hora de ele reportar a falha ao humano.

set -uo pipefail

MODE="${GAUNTLET_GATE:-observe}"
MAX_BLOCKS="${GAUNTLET_GATE_MAX_BLOCKS:-2}"
[ "$MODE" = "off" ] && exit 0

# O Claude Code entrega o contexto do hook como JSON no stdin.
INPUT="$(cat 2>/dev/null || true)"
SESSION="$(printf '%s' "$INPUT" \
  | sed -nE 's/.*"session_id"[[:space:]]*:[[:space:]]*"([A-Za-z0-9_-]+)".*/\1/p' | head -1)"
SESSION="${SESSION:-sem-sessao}"

cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
[ -x scripts/check.sh ] || exit 0
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || exit 0

STATE_DIR=".dart_tool/gauntlet-gate"
mkdir -p "$STATE_DIR" 2>/dev/null || exit 0
LOG="$STATE_DIR/gate.log"
LAST_STATE_FILE="$STATE_DIR/last-state"
BLOCKS_FILE="$STATE_DIR/blocks-$SESSION"
find "$STATE_DIR" -name 'blocks-*' -mtime +7 -delete 2>/dev/null || true

log() { printf '%s [%s] sessao=%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$MODE" "$SESSION" "$1" >> "$LOG"; }

# Impressão digital do que o gauntlet julga: commit atual + alterações em Dart e
# nos arquivos de configuração. A aprovação vale só para esta impressão.
state_hash() {
  {
    git rev-parse HEAD 2>/dev/null
    git diff HEAD -- '*.dart' pubspec.yaml pubspec.lock analysis_options.yaml 2>/dev/null
    git ls-files --others --exclude-standard -- '*.dart' 2>/dev/null \
      | while IFS= read -r f; do printf '%s ' "$f"; git hash-object -- "$f" 2>/dev/null; done
  } | git hash-object --stdin
}

STATE="$(state_hash)"
LAST_STATE="$(cat "$LAST_STATE_FILE" 2>/dev/null || true)"

# Nada mudou desde a última verificação aprovada: não há o que julgar de novo.
[ "$STATE" = "$LAST_STATE" ] && exit 0

# Primeira execução no projeto com a árvore limpa: adota o estado atual como base,
# em vez de rodar a suíte inteira numa sessão que não tocou em código.
if [ -z "$LAST_STATE" ] \
  && [ -z "$(git status --porcelain -- '*.dart' pubspec.yaml analysis_options.yaml 2>/dev/null)" ]; then
  printf '%s' "$STATE" > "$LAST_STATE_FILE"
  exit 0
fi

OUTPUT="$(./scripts/check.sh 2>&1)"
STATUS=$?

if [ "$STATUS" -eq 0 ]; then
  printf '%s' "$STATE" > "$LAST_STATE_FILE"
  rm -f "$BLOCKS_FILE"
  log "PASSOU estado=$STATE"
  exit 0
fi

TAIL="$(printf '%s\n' "$OUTPUT" | tail -n 40)"

if [ "$MODE" != "enforce" ]; then
  log "BLOQUEARIA estado=$STATE"
  printf '%s\n---\n' "$TAIL" >> "$LOG"
  exit 0
fi

BLOCKS="$(cat "$BLOCKS_FILE" 2>/dev/null || echo 0)"
case "$BLOCKS" in ''|*[!0-9]*) BLOCKS=0 ;; esac

if [ "$BLOCKS" -ge "$MAX_BLOCKS" ]; then
  log "LIBEROU apos $BLOCKS bloqueios, gauntlet ainda vermelho estado=$STATE"
  exit 0
fi

BLOCKS=$((BLOCKS + 1))
printf '%s' "$BLOCKS" > "$BLOCKS_FILE"
log "BLOQUEOU ($BLOCKS/$MAX_BLOCKS) estado=$STATE"

{
  echo "Gauntlet falhou (bloqueio $BLOCKS de $MAX_BLOCKS) — a sessão não pode encerrar com a verificação vermelha."
  echo
  echo "$TAIL"
  echo
  echo "Corrija a implementação, não o teste nem as regras do gauntlet."
  if [ "$BLOCKS" -ge "$MAX_BLOCKS" ]; then
    echo "Este é o último bloqueio: se ainda estiver vermelho na próxima parada, o gate libera."
    echo "Nesse caso não mascare a falha — encerre reportando ao usuário o que falha,"
    echo "o que cada tentativa mudou e qual é a hipótese atual."
  fi
} >&2
exit 2
