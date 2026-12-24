import { getContext, setContext } from 'svelte';
import { Player } from './player.svelte';
import { SudokuGame } from './sudoku.svelte';
import type { SudokuCell } from './types';

export { Player, SudokuGame };

export type { SudokuCell };

const playerKey = Symbol('Player');
const gameKey = Symbol('Sudokusu');

export const setPlayer = () => setContext(playerKey, new Player());
export const getPlayer = () => getContext<Player>(playerKey);

/** Chooses the game that the components of a page show */
export const setSudokusuContent = (game: SudokuGame) => setContext(gameKey, game);
export const getSudokusuContent = () => getContext<SudokuGame>(gameKey);
