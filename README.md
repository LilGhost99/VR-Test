# DON'T LET IT IN — VR

A horror game for Meta Quest (WebXR), played in the browser. You ride an elevator down 20 floors. On each floor the doors open and someone walks toward you: let the **humans** in and press **CLOSE** if it **isn't human**.

## How to play
- **Quest:** open the GitHub Pages link in the Quest Browser → **ENTER VR**. Point at the **CLOSE** button and pull the trigger (or touch it with your hand).
- **Without VR (phone/PC):** **PLAY WITHOUT VR**, drag to look, tap/click CLOSE (or press SPACE).
- Headphones recommended: the sound is positional.

## Structure
- `src/main.js`: game loop, VR, input, game logic
- `src/elevator.js`, `src/corridor.js`: scenery (5 hallway styles plus the lobby)
- `src/humanoid.js`: low-poly characters with pixel-art faces
- `src/audio.js`: all sounds are generated in code (no audio files)
- `src/visitors/`: humans and monsters. Each file registers its characters with `human({...})` / `monster({...})` (the contract is in `registry.js`)

No build step needed: it's static HTML + ES modules (three.js lives in `vendor/`).
