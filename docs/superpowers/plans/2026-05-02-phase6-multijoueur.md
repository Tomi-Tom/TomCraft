# Phase 6 — Multijoueur consolidé

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Passer d'un multijoueur "preuve de concept" (P2P WebRTC, JSON, validation 0, pas de reconnect) à un multijoueur **fiable, sécurisé et agréable** : auto-reconnect, lobby, ping affiché, voice chat, snapshots delta-encodés, suite d'exploit-tests.

**Architecture:** Tout repose sur les fondations Phase 1 (validation host) + Phase 2.10 (protocol v2 binaire + ENTITY_SYNC). Cette phase ajoute les features réseau de qualité production : résilience (reconnect), observabilité (ping, désync warn), confort (lobby, chat, voice), efficacité (delta), sécurité (suite exploit).

**Tech Stack:** WebRTC (DataChannel + audio MediaStream), `BroadcastChannel` (lobby same-origin optionnel), `crypto.subtle` (signing), Vitest (mock RTC).

**Pré-requis :** Phase 1 (validation inputs) + Phase 2.10 (binary protocol + ENTITY_SYNC) mergées.

---

## File Structure

| Chantier                    | Fichiers                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------ |
| 6.1 Auto-reconnect          | `src/network/peerConnection.ts`, `src/network/reconnectStrategy.ts` (new)            |
| 6.2 Ping/RTT + désync       | `src/network/pingPong.ts` (new), `src/ui/multiplayerStatus.ts` (new)                 |
| 6.3 Lobby UI complet        | `src/ui/multiplayerUI.ts` (rewrite section lobby), `src/network/lobbyState.ts` (new) |
| 6.4 Chat amélioré           | `src/ui/chatPanel.ts` (refactor), `src/network/chatHistory.ts` (new)                 |
| 6.5 Voice chat              | `src/network/voiceChat.ts` (new), `src/audio/spatialAudio.ts` (new)                  |
| 6.6 Snapshot delta encoding | `src/network/snapshotEncoder.ts` (new), `src/network/protocol.ts`                    |
| 6.7 Tests réseau exhaustifs | `src/tests/network/*.test.ts`                                                        |
| 6.8 Anti-cheat / signing    | `src/network/messageSigner.ts` (new), `src/network/hostSystem.ts`                    |

---

# Chantier 6.1 — Auto-reconnect

## Tasks

- [ ] **6.1.1 Détecter perte connexion** : `peerConnection` `oniceconnectionstatechange` → `disconnected` ou `failed`.
- [ ] **6.1.2 Stratégie backoff exponentiel** : retry après 1s, 2s, 4s, 8s, 16s (max 5 tentatives).
- [ ] **6.1.3 Reuse SDP existant si possible** ; sinon, ICE restart (`pc.restartIce()`).
- [ ] **6.1.4 UI feedback** : toast "Reconnexion en cours… (tentative 2/5)".
- [ ] **6.1.5 Préserver état joueur côté host** pendant la fenêtre reconnect (ne pas immédiatement despawn) — keep entity en "frozen" 30s.
- [ ] **6.1.6 Tests** : mock RTC, simuler `pc.iceConnectionState = 'failed'`, expect retry sequence.
- [ ] **6.1.7 Smoke** : couper Wi-Fi 5s puis remettre, vérifier reconnect transparent.

---

# Chantier 6.2 — Ping/RTT + désync detection

## Tasks

- [ ] **6.2.1 PingPong messages** (`MsgType.PING`, `MsgType.PONG` ajouté à `protocol.ts`).
- [ ] **6.2.2 Guest → host : `PING { id, sentAt: performance.now() }` chaque 1s ; host → guest : `PONG { id, hostTime: performance.now() }`.**
- [ ] **6.2.3 Calcul RTT** = `now - sentAt`. Estimation clock skew = `(rtt/2) - (hostTime - sentAt)`.
- [ ] **6.2.4 Affichage UI** : badge en bas-droite "Ping: 42ms", couleur verte (<100ms), jaune (<300ms), rouge (>300ms).
- [ ] **6.2.5 Désync warn** : si guest ne reçoit pas de `PLAYER_STATE`/`ENTITY_SYNC` pendant 500ms → toast "Lag réseau".
- [ ] **6.2.6 Tests : ping calcul correct, désync warn déclenché.**
- [ ] **6.2.7 Smoke** : devtools → throttle network → vérifier badge change couleur.

---

# Chantier 6.3 — Lobby UI complet

## Tasks

- [ ] **6.3.1 Lobby state** : host maintient `lobbyState: { players: [{id, name, ready, ping}], maxPlayers, started }`.
- [ ] **6.3.2 Broadcast lobby state** chaque fois qu'il change.
- [ ] **6.3.3 UI lobby** : liste joueurs (nom, ping, ready ✓/✗, kick btn pour host), bouton "Ready", bouton "Start" actif si tous ready.
- [ ] **6.3.4 Choix nom joueur** : champ saisie au join, valider via `sanitizePlayerName` (Phase 0.10).
- [ ] **6.3.5 Kick** : host envoie `MsgType.KICK` au peer ciblé, peer ferme sa connexion + retourne au menu.
- [ ] **6.3.6 Ban list (sessionnel)** : host stocke `bannedPeerIds: Set<string>` ; refus auto au prochain `JOIN_REQUEST`.
- [ ] **6.3.7 Max players setting** : 2/4/8/16, default 4.
- [ ] **6.3.8 Tests** : ready toggle, start gate, kick removes peer, ban refuses re-join.
- [ ] **6.3.9 Smoke** : 3 onglets (1 host + 2 guests), toggle ready, kick, ban.

---

# Chantier 6.4 — Chat amélioré

## Tasks

- [ ] **6.4.1 Scrollback** : conserver 200 derniers messages locaux, scrollable.
- [ ] **6.4.2 Persist chat history** : optionnel localStorage, max 1000 lignes.
- [ ] **6.4.3 Slash commands** : `/help`, `/me <action>`, `/whisper <player> <msg>`, `/list`, `/clear`.
- [ ] **6.4.4 Whispers** : nouveau MsgType.PRIVATE_MESSAGE, affiché stylisé (italique pourpre).
- [ ] **6.4.5 Mentions** : `@PlayerName` highlight + son de notif.
- [ ] **6.4.6 Tests : sanitize encore appliqué (Phase 0.10), commands parsées correctement.**

---

# Chantier 6.5 — Voice chat

## Tasks

- [ ] **6.5.1 Récupérer microphone** : `getUserMedia({audio: true})`, gestion permission denied.
- [ ] **6.5.2 Ajouter MediaStream à RTCPeerConnection** : `pc.addTrack(audioTrack, stream)`.
- [ ] **6.5.3 Côté receiver** : `pc.ontrack` → connecter à `<audio autoplay>`.
- [ ] **6.5.4 Push-to-talk (V key) ou voice activity detection (VAD).** Default PTT.
- [ ] **6.5.5 Spatial audio (optionnel)** : appliquer `PannerNode` selon distance/direction du speaker dans le monde 3D.
- [ ] **6.5.6 UI** : icône micro par joueur (off/PTT/active), volume slider.
- [ ] **6.5.7 Mute global**.
- [ ] **6.5.8 Tests** : mock getUserMedia, vérifier track ajouté.
- [ ] **6.5.9 Smoke 2 onglets : speech audible.**

---

# Chantier 6.6 — Snapshot delta encoding

## Architecture

- Au lieu de broadcaster `PLAYER_STATE` complet 20×/s, n'envoyer que les **deltas** depuis le dernier ack.
- Maintien d'un dictionnaire de baseline par peer.

## Tasks

- [ ] **6.6.1 SnapshotEncoder** : `encodeDelta(prevSnapshot, currentSnapshot): bytes`.
- [ ] **6.6.2 Acks périodiques** : guest renvoie `MsgType.SNAPSHOT_ACK { lastReceivedSeq }`.
- [ ] **6.6.3 Host garde dernière baseline ackée par peer** : encode delta vs cette baseline.
- [ ] **6.6.4 Si baseline trop vieille (>5s), full snapshot resync.**
- [ ] **6.6.5 Tests delta encoder/decoder symétrie**.
- [ ] **6.6.6 Bench** : bandwidth -60% vs Phase 2.10 baseline.

---

# Chantier 6.7 — Tests réseau exhaustifs

## Tasks

- [ ] **6.7.1 Test reconnect** : mock pc.iceConnectionState transitions, vérifier backoff sequence.
- [ ] **6.7.2 Test exploit suite** :
  - PlayerInput avec NaN/Infinity → drop.
  - Spam jump (1000/s) → vel.dy appliqué ≤4 fois/s (rate limit Phase 1.4.3).
  - Coordonnées block hors monde → drop.
  - BlockType inconnu → drop.
  - Chat oversize → tronqué (Phase 0.10).
  - Message > MAX_MESSAGE_SIZE (4KB) → drop.
- [ ] **6.7.3 Test 4-peer scenario** : simuler 1 host + 3 guests, mesurer messages/s, vérifier pas de désync.
- [ ] **6.7.4 Test packet loss** : utiliser RTC API pour injecter perte 5%, vérifier interpolation continue rendre joueurs distants smooth.
- [ ] **6.7.5 Test latence haute** : 300ms RTT, vérifier interpolation s'adapte (`interpDelay = max(rtt, 100ms)`).
- [ ] **6.7.6 Coverage cible** : `src/network/` ≥85%.

---

# Chantier 6.8 — Anti-cheat (signing optionnel)

## Tasks

- [ ] **6.8.1 Host signe `JOIN_ACCEPT` avec clé HMAC ephemeral** ; guest renvoie le sig dans chaque message → host vérifie.
- [ ] **6.8.2 Empêche un peer malicieux de spoof messages d'autres peers** (utile si proxy/relay).
- [ ] **6.8.3 Optionnel** : skip si overhead jugé excessif. Mesurer.
- [ ] **6.8.4 Tests : msg sans sig valide → reject.**

---

## Verification finale Phase 6

```bash
pnpm install --frozen-lockfile
pnpm lint && pnpm exec tsc --noEmit && pnpm test && pnpm build
```

Smoke checklist :

- [ ] 1 host + 3 guests jouent ensemble 30 min sans désync.
- [ ] Couper Wi-Fi 5s d'un guest → reconnect transparent.
- [ ] Ping affiché en bas-droite, change couleur sous throttle.
- [ ] Lobby ready/start/kick/ban fonctionne.
- [ ] Chat : `/help`, mentions, whispers, scrollback OK.
- [ ] Voice chat : 2 joueurs s'entendent en parlant.
- [ ] Bandwidth (DevTools Network) ≤30 KB/s par peer en jeu actif.
- [ ] Exploit suite : 100% des tests vérifient reject.

## Estimation effort

| Chantier                   | Effort        |
| -------------------------- | ------------- |
| 6.1 Auto-reconnect         | 1.5 j         |
| 6.2 Ping/RTT/désync        | 1 j           |
| 6.3 Lobby complet          | 2 j           |
| 6.4 Chat amélioré          | 1 j           |
| 6.5 Voice chat             | 2 j           |
| 6.6 Snapshot delta         | 1.5 j         |
| 6.7 Tests exhaustifs       | 1 j           |
| 6.8 Anti-cheat (optionnel) | 1 j           |
| **Total Phase 6**          | **~11 jours** |

---

## Next phase

→ `2026-05-02-phase7-quality-infrastructure.md` — Tests manquants critiques, tooling, docs, coverage thresholds, perf scripts, contributor guide.
