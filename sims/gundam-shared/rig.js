// RX-78-2's joints, in sim metres (x forward, y up, z to the machine's right). Measured off the downloaded
// model's own skeleton ("Gundam Evolution RX-78-2" by NAJWAN_ID, Sketchfab, CC BY 4.0): the file's bind pose
// is a T-pose, z up, x lateral, -y forward, 1.8 m tall; joints here are scaled 10x to 18 m.
// sole ~0.05, toe base 0.74, ankle 1.46, knee 7.09, hip 10.62, shoulders 14.98, head 16.25.

export const MODEL = {
  top: 17.8, // the crest
  // [lateral from the centre line, height, forward], metres; mirrored for the left side
  hip: [1.25, 10.62, -0.27],
  knee: [1.25, 7.09, -0.22],
  ankle: [1.25, 1.46, -0.41],
  toe: [1.25, 0.74, 0.96],
  heel: [1.25, 0.74, -1.0],
  shoulder: [2.79, 14.98, -0.37],
  pauldron: [3.2, 15.6, -0.37],
  elbow: [5.36, 14.98, -0.4],
  wrist: [8.33, 14.98, -0.37],
  fingers: [9.23, 15.1, 0.02],
  thumb: [8.46, 14.89, 0.05],
  waist: [0, 12.79, -0.12],
  neck: [0, 16.25, -0.38],
  crown: [0, 17.8, -0.3],
  reactor: [0, 13.9, 1.0], // the cockpit / core-block hatch in the chest
};

export const joint = (key, side = 1) => {
  const [l, h, f] = MODEL[key];
  return [f, h, side * l];
};
