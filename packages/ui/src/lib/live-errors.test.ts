import { expect, test } from 'bun:test';
import { mergeLiveErrors } from './live-errors';

test('a touched field shows what the check finds now; untouched fields keep their messages', () => {
  const previous = { name: ['too short'], email: ['server says taken'], 'address.city': ['required'] };
  const found = { name: ['too long'], slug: ['required'], 'address.city': ['required'] };
  expect(mergeLiveErrors(previous, found, new Set(['name']))).toEqual({ email: ['server says taken'], 'address.city': ['required'], name: ['too long'] });
});

test('a fixed value loses its message, a server error goes once the field changes', () => {
  expect(mergeLiveErrors({ name: ['too short'], email: ['taken'] }, {}, new Set(['name', 'email']))).toEqual({});
});

test('nested paths belong to their top-level field', () => {
  expect(mergeLiveErrors({ 'address.city': ['required'] }, { 'address.zip': ['bad'] }, new Set(['address']))).toEqual({ 'address.zip': ['bad'] });
});

test('an untouched empty field never says required before a save', () => {
  expect(mergeLiveErrors({}, { title: ['required'], name: ['too short'] }, new Set(['name']))).toEqual({ name: ['too short'] });
});

import { mergeLiveInlineErrors, touchInline, type TouchedInline } from './live-errors';

const row = (key: string, values: Record<string, unknown>) => ({ key, values: values as never });

test('only the cells someone edited are marked; a new row marks nothing until it is edited', () => {
  const touched: TouchedInline = { cells: new Map(), rows: false };
  touchInline(touched, [row('1', { sku: 'A', price: '10' })], [row('1', { sku: 'A', price: '1x' }), row('n1', { sku: '', price: '' })]);
  expect([...touched.cells.entries()].map(([key, cells]) => [key, [...cells]])).toEqual([['1', ['price']]]);
  expect(touched.rows).toBe(true);
  touchInline(touched, [row('n1', { sku: '', price: '' })], [row('n1', { sku: 'B', price: '' })]);
  expect([...(touched.cells.get('n1') ?? [])]).toEqual(['sku']);
});

test('a touched cell follows the check, untouched cells and other rows keep what they show', () => {
  const previous = { variants: { rows: { '1': { price: ['server: too low'], sku: ['taken'] } }, inline: [] } };
  const found = { variants: { rows: { '1': { price: ['must be a number'] }, n1: { sku: ['required'] } }, inline: ['at least 1'] } };
  const touched = { variants: { cells: new Map([['1', new Set(['price'])]]), rows: false } };
  expect(mergeLiveInlineErrors(previous, found, touched)).toEqual({ variants: { rows: { '1': { sku: ['taken'], price: ['must be a number'] } }, inline: [] } });
});

test('the row count message follows the check once rows were added or removed; a fixed cell clears', () => {
  const previous = { files: { rows: { '1': { title: ['required'] } }, inline: [] } };
  const touched = { files: { cells: new Map([['1', new Set(['title'])]]), rows: true } };
  expect(mergeLiveInlineErrors(previous, { files: { rows: {}, inline: ['at most 3'] } }, touched)).toEqual({ files: { rows: {}, inline: ['at most 3'] } });
  expect(mergeLiveInlineErrors(previous, {}, touched)).toEqual({});
});
