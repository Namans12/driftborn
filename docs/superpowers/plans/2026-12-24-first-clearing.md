# First Playable Clearing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** One clearing a person can walk through in a browser, where the live RL picks each encounter and learns from what the player does.

**Architecture:** `src/play/` holds the rules of a clearing as a plain simulation, `step(clearing, input, seconds)`, with no graphics. `src/ui/` draws it with Phaser and shows all text as HTML over the canvas. `src/rl/` is unchanged by either.

**Tech Stack:** TypeScript, Vite, Phaser, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-playable-rl-demo-design.md`

## Global Constraints

- The clearing is reused for all 24 encounters. The loop road, laps, evening light, relic and results page come in the next plan.
- Walking past must always be possible, and leaving partway always ends the encounter.
- The game never shows who picked an encounter.
- Sessions are saved in the browser after every encounter. Nothing is sent anywhere.
- Controls: arrows or WASD to walk, E and F to choose a way, Space to act, 1 to 3 in talks, Y and N to answer, B for the belief panel.
- Which way sits on E is balanced: each trait half the time, and the main way half the time.

## Review Focus

- Window loses focus while a key is held: the player stops instead of walking on.
- Tab hidden during an encounter: hidden time is not counted.
- Reload mid-session: "Continue" returns to the same encounter.
- Saved data missing or damaged: the game starts fresh instead of breaking.
- Every way of all 12 encounters can be finished, and hidden things are always reachable.

## Tasks

- [x] **1. Content.** `src/play/content.ts`: scene, two ways and result lines for all 12 encounters. Tests: every encounter has both ways; key balance holds.
- [x] **2. Rules.** `src/play/clearing.ts`: `createClearing(encounter, seed)`, `step(clearing, input, seconds)`, `outcomeOf(clearing): Outcome`. Four actions: fight two foes, restore by holding while calm, explore for three hidden things, deal over up to three rounds. Tests: an autopilot finishes all 24 ways; walking past, leaving partway and losing give the right outcome; long frames are capped.
- [x] **3. Saving.** `src/play/save.ts`: current session and finished sessions. Tests: round trip, damaged data, storage that refuses writes.
- [x] **4. Screen.** `index.html`, `src/main.ts`, `src/ui/`: character and mode choice, clearing, prompts, belief panel, switch message, ending text.
- [x] **5. Check in a real browser.** Play encounters with each action, walk past, reload mid-session, open the panel, finish a session, and read the console for errors.
