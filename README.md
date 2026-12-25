# Where she leads

[Enter the meadow](https://poureyasohbati.github.io/kewpie/) on a winter evening. The walk begins in the grass. Tap or press **Space** to move forward when you’re ready.

## Playing through Dreamspace

Choose **Where she leads** from your registered worlds for optional voice commands and shared hand tracking. Dreamspace asks before listening. To play through a GitHub repository portal, choose **GitHub repo** and enter `PoureyaSohbati/kewpie`. That route supports taps and keys. Both routes open in the meadow.

- **Desktop.** Use **WASD** to walk, **Shift** to run, and **Space** to interact. Use the mouse or arrow keys to look around. **Esc** releases mouse look.
- **Touch.** Use the sticks to move and look around. Tap to interact and swipe to throw.
- **Settings.** Pause at any time. You can enable hand tracking here in a supported world or standalone browser. In the standalone game, choosing voice controls downloads an English speech model of about 40 MB. The standalone recognizer runs on your device.
- For a lighter scene, add `?lite` to the main link. Reduced motion is available in settings. The ending has fireworks and brief flashes.

<details>
<summary>Walkthrough, controls and scene links (spoilers)</summary>

Follow Kewpie from the meadow into the snow. The walk leads to the Christmas tree on the first hill. Choose **Find my present** or press **G** and open the box with your name on it. Watch the right side of the tree as the lid lifts.

## Kewpie and Kira

Kira comes out to greet you the first time a matching present opens. Four of the nineteen portraits on the tree are hers.

Tap either dog to pet her. You can also choose **Kewpie** or **Kira** with the buttons or the left and right arrow keys. Try **Pet** (**P**), **Sit** or **Stand** (**S**), **Tilt** (**H**) or **Jump** (**J**). Say “Do you?” or press **T** while they’re together to see both heads tilt.

Choose either dog before taking your present. **Both dogs** or **B** brings you back to the pair so you can switch dogs and play again.

| Name tag | What to do |
| --- | --- |
| CJ | Throw the ball with a swipe, a click or **Space**. Take it back from her for another throw. |
| Steven | Hold the duck and pull side to side. Release to let her pull back. |
| Michelle | Take the leash. When she steps aside, use the bag on your other hand to pick up after her. |

**Stop playing** leaves any game, including a throw or tug. Use **X** or press **Esc** while playing with a present. **Play together** brings the dogs back without repeating Kira’s entrance. The settings button pauses the walk. When you’re ready to continue from the tree, look up for three seconds.

[Start at the tree](https://poureyasohbati.github.io/kewpie/?section=S11) · [Go straight to the presents](https://poureyasohbati.github.io/kewpie/?section=S11&gifts) · [Take the mountain pass](https://poureyasohbati.github.io/kewpie/?mountain)

In a registered world, your profile name determines which present opens. Guests can enter a first name at the tree.

</details>

## Running a copy

Serve this folder over HTTP, for example with `python3 -m http.server 8080 --bind 127.0.0.1`. Visit [localhost](http://127.0.0.1:8080/) in a WebGL 2 browser. The entry point is `index.html`. GitHub Pages serves the root of `main` directly.

## Checking the reunion

Run `node tests/reunion.mjs` with Node 24. The test covers gift ownership, Kira’s entrance, spacing, commands, toy handoffs, reduced motion, stopping and rejoining.

[Credits and third-party notices](CREDITS.md)
