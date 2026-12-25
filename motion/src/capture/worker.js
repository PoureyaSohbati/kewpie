// This worker sees one downscaled video frame at a time. Transfer the landmarks
// only. Never encode a frame or open a remote connection.
import { FilesetResolver, FaceLandmarker, HandLandmarker, PoseLandmarker } from "../../lib/vision/vision_bundle.mjs";

let tracker, mode, last = 0;
self.onmessage = async ({ data }) => {
  const { bitmap } = data;
  try {
    if (data.type === "init") {
      const wasm = await FilesetResolver.forVisionTasks(new URL("../../lib/vision/wasm", import.meta.url).href, true);
      mode = data.mode;
      const face = mode === "face", hands = mode === "hands";
      const model = face || hands ? mode : data.lite ? "lite" : "full";
      const response = await fetch(new URL("../../models/" + model + ".task", import.meta.url));
      if (!response.ok) throw Error("Tracking model unavailable. Run npm run setup and restart the studio.");
      const Task = face ? FaceLandmarker : hands ? HandLandmarker : PoseLandmarker;
      const options = face ? {
        numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
      } : hands ? { numHands: 2, minHandPresenceConfidence: 0.5 } :
        { numPoses: 1, outputSegmentationMasks: false, minPosePresenceConfidence: 0.5 };
      tracker = await Task.createFromOptions(wasm, {
        baseOptions: { modelAssetBuffer: new Uint8Array(await response.arrayBuffer()), delegate: "CPU" },
        runningMode: "VIDEO", minTrackingConfidence: 0.5, ...options,
      });
      postMessage({ type: "ready" });
      return;
    }
    last = Math.max(last + 1, Math.round(data.seconds * 1000));
    const result = tracker.detectForVideo(bitmap, last);
    if (mode === "face") {
      postMessage({ type: mode, width: bitmap.width, points: result.faceLandmarks[0],
        shapes: result.faceBlendshapes[0]?.categories, matrix: result.facialTransformationMatrixes[0]?.data });
    } else if (mode === "hands") {
      postMessage({ type: mode, hands: result.landmarks.map((points, i) => ({
        points, world: result.worldLandmarks[i], label: result.handedness[i]?.[0],
      })) });
    } else postMessage({ type: "pose", points: result.landmarks[0], world: result.worldLandmarks[0] });
  } catch (error) {
    postMessage({ type: "failure", message: error.message || "Tracker could not load." });
  } finally {
    bitmap?.close();
  }
};
