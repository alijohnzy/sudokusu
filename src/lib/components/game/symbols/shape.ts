/** On a grid of 24 × 24 */
export interface Shape {
	d: string;
	/** Of a line. Without it, the shape is filled. */
	width?: number;
	/** Missing on letters, which have the colour of the text */
	day?: string;
	night?: string;
	/** Lies on top of the others. In one colour, it is a hole in them. */
	isCut?: boolean;
}

export const fill = (d: string, day?: string, night = day): Shape => ({ d, day, night });
export const line = (d: string, width: number, day: string, night = day): Shape => ({
	...fill(d, day, night),
	width
});
export const cut = (shape: Shape): Shape => ({ ...shape, isCut: true });

export const oval = (x: number, y: number, across: number, down: number) =>
	`M${x - across} ${y}a${across} ${down} 0 1 0 ${2 * across} 0a${across} ${down} 0 1 0 ${-2 * across} 0z`;
export const dot = (x: number, y: number, radius: number) => oval(x, y, radius, radius);
