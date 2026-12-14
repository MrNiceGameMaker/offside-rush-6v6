# Goal Giant on CrazyGames

## Build and upload

Run `npm run build:crazygames`. In the Developer Portal, choose **Select folder** and upload `dist-crazygames`, which contains `index.html` and its assets. An archive is useful for transferring the build between devices. The separate `npm run build` command builds the original browser-installable game.

The portal build targets Basic Launch without an SDK. Keep it under 50 MB and 1,500 files. A build under 20 MB is eligible for the size criterion on the mobile homepage. The build script checks the file count, the Basic Launch size cap, relative entry-page URLs and the absence of active installation components. [Technical requirements](https://docs.crazygames.com/requirements/technical/)

The opening artwork and progress bar appear for at least three seconds. New players then land in the character creator with England selected. The career opening starts after the player creates a profile. Returning players can continue their career from the title or resume an active match. CrazyGames supplies fullscreen and orientation. Choose landscape in the submission settings. The game provides keyboard and touch controls, an English interface, and independent volume sliders for music, stadium crowd and sound effects. Options are available from the character creator, menus and matches. Career progress is saved in the browser, and save codes can be copied between devices. [Gameplay requirements](https://docs.crazygames.com/requirements/gameplay/)

Full Launch has additional SDK requirements, including gameplay lifecycle events and platform audio settings. Basic Launch runs without monetization. [Launch requirements](https://docs.crazygames.com/requirements/intro/) · [Advertising requirements](https://docs.crazygames.com/requirements/ads/)

## Portal listing

**Title** Goal Giant

**Description** Play fast 6v6 indoor football. Turn rebounds off the boards into goals and time spectacular bicycle kicks. Create your player, start as a 16-year-old rookie and rise through four divisions. Meet your rival, upgrade your skills and revisit your best goals in the Replay Album.

**Controls** Move with WASD or the arrow keys. Tap Space to pass or take a quick shot, and hold Space to charge a shot. Press P to pause. On mobile, drag the joystick to move and tap or hold the action side of the screen. Joystick side, sensitivity and sound are adjustable in Options.

## Cover files and preview

The portal asks for three cover images at 1920×1080, 800×1200 and 800×800. The approved stadium celebration artwork is framed separately for each size. The player’s shirt carries the game title.

A preview uses 15–20 seconds of representative gameplay and silent exports in the listed aspect ratios. The documented A/B testing feature is for games in Full Launch. [Cover and preview requirements](https://docs.crazygames.com/requirements/game-covers/)

## Art and audio

The six new goal panels and the Arena Ignition score are original to Goal Giant. The 164 BPM theme combines synthesized rhythm guitars, bass and drums with upright piano, horn, trumpet and violin samples from [Versilian Studios Chamber Orchestra Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e) under [CC0](https://github.com/sgossner/VSCO-2-CE/blob/440300901dfe9275fd84e0b7763af1f8443ae62e/LICENSE). The match effects are synthesized by the game.

To render the score with Python and NumPy, run `python tools/compose_rock_theme.py theme.wav --samples <local-sample-folder> --fetch`. Omit `--fetch` on subsequent renders. Encode the result as stereo MP3 at 128 kbps. Only the finished track ships with the game.

The match crowd uses existing CC0 field recordings. [Stadium Crowd by stomachache](https://freesound.org/people/stomachache/sounds/274516/) · [General Ambience by itmightgetloud](https://freesound.org/people/itmightgetloud/sounds/829454/) · [Goal reaction source by itmightgetloud](https://freesound.org/people/itmightgetloud/sounds/829455/)

Chakra Petch and Russo One are served from the game bundle with their SIL Open Font License notices in `public/fonts`.
