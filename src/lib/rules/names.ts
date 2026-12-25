// How the players of a Match are called, on the screen and in notifications

export interface Named {
	/** Null for a hidden player, and for a deleted one */
	nickname: string | null;
	isDeleted: boolean;
}

export const nameOf = ({ nickname, isDeleted }: Named) =>
	nickname ?? (isDeleted ? 'Deleted player' : 'Hidden player');

/** Such as "Ada, Ben and Zoe", or "Ada, Ben and 2 others" */
export function listOf(names: string[], most = Infinity): string {
	if (names.length > most)
		return listOf([...names.slice(0, most - 1), `${names.length - most + 1} others`]);
	return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
