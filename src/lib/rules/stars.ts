export function starsFor(mistakes: number): number {
	if (mistakes === 0) return 4;
	if (mistakes <= 2) return 3;
	if (mistakes <= 4) return 2;
	return 1;
}
