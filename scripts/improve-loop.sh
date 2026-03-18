#!/bin/bash
# ─── TomCraft Continuous Improvement Loop ───
# Uses Claude Code agents (via the current session) to improve the game.
# Run this from inside a Claude Code session with: /bash scripts/improve-loop.sh
# Or manually launch claude with a prompt referencing this plan.
#
# Usage: ./scripts/improve-loop.sh [iterations]
#   Default: 3 iterations
#
# NOTE: For best results, run from within Claude Code where agents
# have access to the full codebase context and can edit files directly.

set -e
cd "$(dirname "$0")/.."

ITERATIONS=${1:-3}
LOG_DIR="logs/improve"
mkdir -p "$LOG_DIR"

echo "═══════════════════════════════════════════════"
echo "  TomCraft Continuous Improvement Loop"
echo "  Iterations: $ITERATIONS"
echo "═══════════════════════════════════════════════"

for i in $(seq 1 "$ITERATIONS"); do
  TIMESTAMP=$(date +%Y%m%d-%H%M%S)
  LOG="$LOG_DIR/$TIMESTAMP-iteration-$i.log"

  echo ""
  echo "── Iteration $i/$ITERATIONS ($TIMESTAMP) ──"

  # Step 1: Analyze & pick the most impactful improvement
  echo "  [1/4] Analyzing codebase and picking improvement..."
  TASK=$(claude -p "$(cat <<'ANALYZE'
Tu travailles sur TomCraft (/home/tomi-tom/Desktop/MineOnline), un clone Minecraft en TypeScript/Three.js.

Analyse rapidement le code et choisis UNE seule amélioration à implémenter maintenant.
Critères de sélection :
- Impact visible élevé pour le joueur
- Faisable en moins de 100 lignes de changements
- Ne casse rien d'existant
- Améliore gameplay, visuel, UX, ou performance

Réponds UNIQUEMENT avec un JSON (pas de markdown) :
{"title": "...", "description": "...", "files": ["..."], "category": "gameplay|visual|ux|perf"}
ANALYZE
  )" --output-format text 2>/dev/null)

  echo "  Task: $TASK"
  echo "$TASK" >> "$LOG"

  # Step 2: Implement
  echo "  [2/4] Implementing..."
  claude -p "$(cat <<IMPLEMENT
Tu travailles sur TomCraft (/home/tomi-tom/Desktop/MineOnline).
Implémente cette amélioration :
$TASK

Règles :
- Modifie le minimum de fichiers nécessaires
- Ne casse pas les tests existants
- Respecte le style du code existant (eslint: max 200 lignes/fichier, max 30 lignes/fonction, pas de non-null assertions)
- Après l'implémentation, lance : npx tsc --noEmit && npx vitest run
- Si les tests échouent, corrige jusqu'à ce que tout passe
IMPLEMENT
  )" --output-format text >> "$LOG" 2>&1

  # Step 3: Verify
  echo "  [3/4] Verifying..."
  TSC_RESULT=$(npx tsc --noEmit 2>&1 | grep -c "error" || echo "0")
  TEST_RESULT=$(npx vitest run 2>&1 | tail -1)
  echo "  tsc errors: $TSC_RESULT"
  echo "  tests: $TEST_RESULT"

  if [ "$TSC_RESULT" != "0" ]; then
    echo "  ⚠ Type errors found, skipping commit"
    continue
  fi

  # Step 4: Commit (if tests pass)
  if echo "$TEST_RESULT" | grep -q "passed"; then
    echo "  [4/4] All clear — changes ready for review"
    echo "  ✓ Iteration $i complete"
  else
    echo "  ⚠ Tests failed, skipping"
  fi

  echo "  Log: $LOG"
done

echo ""
echo "═══════════════════════════════════════════════"
echo "  Loop complete ($ITERATIONS iterations)"
echo "═══════════════════════════════════════════════"
