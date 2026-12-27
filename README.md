# Where she leads

[Enter the meadow](https://poureyasohbati.github.io/kewpie/) on a winter evening. The walk begins in the grass. Tap or press **Space** to move forward when you’re ready.

## Playing through Dreamspace

Choose **Where she leads** from your registered worlds for optional voice commands and shared hand tracking. Dreamspace asks before listening. To play through a GitHub repository portal, choose **GitHub repo** and enter `PoureyaSohbati/kewpie`. That route supports taps and keys. Both routes open in the meadow.

- **Desktop.** Use **WASD** to walk, **Shift** to run, and **Space** to interact. Use the mouse to look around, or turn with **←** and **→**. Press **I** to look up and **K** to look down. **Esc** releases mouse look.
- **Touch.** Use the sticks to move and look around. Tap to interact and swipe to throw.
- **Phone controller.** In the Dreamspace hub, press **Controller** and scan the code. The left stick walks, the right one looks, **Use** is Space, **Run** runs and **Move** goes through her tricks. **Back** returns to the hub.
- **Settings.** Pause at any time. You can enable hand tracking here in a supported world or standalone browser. In the standalone game, choosing voice controls downloads an English speech model of about 40 MB. The standalone recognizer runs on your device.
- For a lighter scene, add `?lite` to the main link. Reduced motion is available in settings. The ending has fireworks and brief flashes.

<details>
<summary>Walkthrough, controls and scene links (spoilers)</summary>

Follow Kewpie from the meadow into the snow. The walk leads to the Christmas tree on the first hill. Choose **Find my present** or press **G** and open the box with your name on it.

## Playing with Kewpie

When the lid opens you can take your toy or tap Kewpie to pet her. Try **Pet** (**P**), **Sit** or **Stand** (**S**), **Tilt** (**H**) or **Jump** (**J**). Say “Do you?” or press **T** to see her tilt her head. The puppy hangs just below the bow. The tree now has sixteen photos of Kewpie and four of Kira.

**Back to presents** or **B** puts the toy away. You can pet Kewpie or play again.

| Name tag | What to do |
| --- | --- |
| CJ | Throw the ball with a swipe, a click or **Space**. Take it back from her for another throw. |
| Steven | Hold the duck and pull side to side. Release to let her pull back. |
| Michelle | Take the leash. When she steps aside, use the bag on your other hand to pick up after her. |

**Stop playing** leaves any game, including a throw or tug. Use **X** or press **Esc** while playing with a present. Choose **Play with Kewpie** at the tree to return to your opened present. The settings button pauses the walk. When you’re ready to continue from the tree, look up for three seconds.

[Start at the tree](https://poureyasohbati.github.io/kewpie/?section=S11) · [Go straight to the presents](https://poureyasohbati.github.io/kewpie/?section=S11&gifts) · [Take the mountain pass](https://poureyasohbati.github.io/kewpie/?mountain)

In a registered world, your profile name determines which present opens. Guests can enter a first name at the tree.

## At the ocean

Face the water and choose **Press button**. Sparks form Kewpie in her red hat, then Kira in the garden. Each portrait stays in the sky for five seconds before the final message, **We RUFF U!!:** Choose **Play again** to arm the button for one more show. With reduced motion on, the portraits and their curved trails fade in and out.

[Preview the fireworks](https://poureyasohbati.github.io/kewpie/?section=S14) in a standalone browser. The Rift still opens in the meadow.

</details>

## Running a copy

Serve this folder over HTTP, for example with `python3 -m http.server 8080 --bind 127.0.0.1`. Visit [localhost](http://127.0.0.1:8080/) in a WebGL 2 browser. The entry point is `index.html`. GitHub Pages serves the root of `main` directly.

## Checking the game

With Node 24, run `node tests/presents.mjs` to check the ornaments, gift ownership, commands, toy handoffs and interruptions. Run `node --test tests/fireworks.mjs` to check the two portraits, cue timing, reduced motion and replay.

[Credits and third-party notices](CREDITS.md)
