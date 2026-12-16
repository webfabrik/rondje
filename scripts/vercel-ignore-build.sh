#!/usr/bin/env bash
# Vercel "Ignored Build Step": exit 0 = build overslaan, exit 1 = bouwen.
# Slaat de build over als een push alleen docs, tests, migraties of CI-config raakt.
# Zet [skip vercel] in het commitbericht om een build altijd over te slaan.

if [[ "${VERCEL_GIT_COMMIT_MESSAGE:-}" == *"[skip vercel]"* ]]; then
  echo "Overslaan: [skip vercel] in commitbericht."
  exit 0
fi

base="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [[ -z "$base" ]] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  base="HEAD^"
fi

if ! changed=$(git diff --name-only "$base" HEAD 2>/dev/null); then
  echo "Kan wijzigingen niet bepalen; bouwen."
  exit 1
fi

relevant=$(printf '%s\n' "$changed" | grep -v -E \
  -e '\.md$' \
  -e '^docs/' \
  -e '^tests/' \
  -e '^\.github/' \
  -e '^scripts/vercel-ignore-build\.sh$' \
  -e '^\.env\.example$' \
  -e '^supabase/(migrations|templates)/' \
  -e '^supabase/functions/[^_]' \
  | grep -v '^$')

if [[ -z "$relevant" ]]; then
  echo "Overslaan: geen wijzigingen die de website raken."
  exit 0
fi

echo "Bouwen; relevante wijzigingen:"
printf '%s\n' "$relevant" | head -20
exit 1
