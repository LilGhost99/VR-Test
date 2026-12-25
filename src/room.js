// How big the inside of the lift is. One place: walls, hands, bodies, bullets, blood and everybody's spots all read it from here.
// The door wall stays at z = -1 whatever the size; it grows sideways and to the back.
export const GROW = 0.25; // metres more than the first cabin (2 x 2 m) had, on each side and at the back
export const CABIN = { x: 1 + GROW, back: 1 + GROW, front: -1, h: 2.4 };
/** Where the people aboard stand: two at the back, two at the sides. */
export const SPOTS = [[-0.8, 0.9], [0.8, 0.9], [-0.93, -0.02], [0.93, -0.02]];
