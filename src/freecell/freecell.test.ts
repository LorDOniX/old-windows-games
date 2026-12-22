import { describe, expect, it } from 'vitest';
import { rankOf, suitIndex, type CardId } from '../cards/cards';
import { FreeCell, dealGame, type FreeCellState } from './freecell';

const card = (name: string): CardId => 'CDHS'.indexOf(name.at(-1)!) * 13 + 'A23456789TJQK'.indexOf(name[0]!);
const nameOf = (c: CardId) => 'A23456789TJQK'[rankOf(c) - 1]! + 'CDHS'[suitIndex(c)]!;
const cards = (names: string) => names.split(' ').filter(Boolean).map(card);

function table(columns: string[], cells: string[] = [], home = [0, 0, 0, 0]): FreeCellState {
  return {
    cells: Array.from({ length: 4 }, (_, i) => (cells[i] ? card(cells[i]) : null)),
    home: home.map((count, suit) => Array.from({ length: count }, (_, i) => suit * 13 + i)),
    columns: Array.from({ length: 8 }, (_, i) => cards(columns[i] ?? '')),
  };
}

describe('rozdání', () => {
  it('hra číslo 1 odpovídá Windows', () => {
    const rows = dealGame(1).columns;
    expect(rows.map((c) => nameOf(c[0]!)).join(' ')).toBe('JD 2D 9H JC 5D 7H 7C 5H');
    expect(rows.map((c) => nameOf(c[1]!)).join(' ')).toBe('KD KC 9S 5S AD QC KH 3H');
  });

  it('i u nejvyššího čísla rozdá každou kartu právě jednou', () => {
    expect(new Set(dealGame(1_000_000).columns.flat()).size).toBe(52);
  });
});

describe('tahy', () => {
  it('do volného pole jde jen jedna karta', () => {
    const game = new FreeCell(table(['9S 8H']));
    expect(game.canDrop(cards('9S 8H'), { kind: 'cell', index: 0 })).toBe(false);
    expect(game.move({ kind: 'column', index: 0 }, 1, { kind: 'cell', index: 0 })).toBe(true);
    expect(game.state.cells[0]).toBe(card('8H'));
  });

  it('počet karet najednou omezují volná pole a prázdné sloupce', () => {
    const full = ['TD', '9S 8H 7S', 'KC', 'KD', 'KH', 'KS', 'QC', 'QD'];
    const to = { kind: 'column', index: 0 } as const;
    expect(new FreeCell(table(full, ['2C', '2D', '2H'])).canDrop(cards('9S 8H 7S'), to)).toBe(false);
    expect(new FreeCell(table(full, ['2C', '2D'])).canDrop(cards('9S 8H 7S'), to)).toBe(true);
    const oneEmpty = full.with(7, '');
    expect(new FreeCell(table(oneEmpty, ['2C', '2D', '2H', '3H'])).capacity(to)).toBe(2);
    // Cílový prázdný sloupec se nepočítá.
    expect(new FreeCell(table(oneEmpty, ['2C', '2D', '2H', '3H'])).capacity({ kind: 'column', index: 7 })).toBe(1);
  });

  it('zvedne jen řadu střídavých barev', () => {
    const game = new FreeCell(table(['9S 8S 7H']));
    expect(game.pickUp({ kind: 'column', index: 0 }, 0)).toEqual([]);
    expect(game.pickUp({ kind: 'column', index: 0 }, 1)).toEqual(cards('8S 7H'));
  });

  it('kliknutím najde nejdelší řadu, která se vejde', () => {
    const game = new FreeCell(table(['TD', 'KC 9S 8H 7S']));
    expect(game.bestRun({ kind: 'column', index: 1 }, { kind: 'column', index: 0 })).toBe(1);
    expect(game.bestRun({ kind: 'column', index: 0 }, { kind: 'column', index: 1 })).toBe(-1);
  });
});

describe('automatické odkládání', () => {
  it('pošle esa a dvojky, ale nechá kartu, která se ještě může hodit', () => {
    const game = new FreeCell(table(['KC 3H', 'KD 3S', '9C QS 2C', 'KS JD'], [], [1, 2, 2, 2]));
    // Piková trojka už potřeba není, srdcová čeká, až bude doma 2C.
    expect(game.autoPlay().map(nameOf)).toEqual(['3S', '2C', '3H']);
    const waiting = new FreeCell(table(['KC 3H', '2S 9C QS', 'KS JD', '2C TH'], [], [1, 2, 2, 1]));
    expect(waiting.autoPlay()).toEqual([]);
  });

  it('dohraje hru, jakmile jsou sloupce seřazené', () => {
    const game = new FreeCell(table(['KC QC JC', 'KH QH', 'KD QD', 'KS QS JS'], [], [10, 11, 11, 10]));
    expect(game.autoPlay()).toHaveLength(10);
    expect(game.isWon).toBe(true);
  });

  it('vrátí se spolu s tahem', () => {
    const start = table(['KS QD AC 5H', '6S']);
    const game = new FreeCell(start);
    game.move({ kind: 'column', index: 0 }, 3, { kind: 'column', index: 1 });
    expect(game.autoPlay().map(nameOf)).toEqual(['AC']);
    game.undo();
    expect(game.state).toEqual(start);
  });
});

it('pozná, že už nejde táhnout', () => {
  const columns = ['KS', 'KC', 'KH', 'KD', 'JS', 'JC', 'JH', 'JD'];
  expect(new FreeCell(table(columns, ['9S', '9C', '9H', '9D'])).hasMoves).toBe(false);
  expect(new FreeCell(table(columns, ['9S', '9C', '9H'])).hasMoves).toBe(true);
  expect(new FreeCell(table(columns, ['9S', '9C', '9H', 'TS'])).hasMoves).toBe(true);
});
