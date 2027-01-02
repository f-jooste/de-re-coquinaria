// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import TagFilter from '../TagFilter';
import { makeRecipe } from '../../lib/testing/recipe-fixture';

afterEach(cleanup);

const recipes = [
  makeRecipe({ slug: 'tacos', title: 'Tacos', tags: ['Mexican', 'weeknight'] }),
  makeRecipe({ slug: 'pozole', title: 'Pozole', tags: ['mexican'] }),
  makeRecipe({ slug: 'omelette', title: 'Omelette', tags: ['weeknight'] }),
  makeRecipe({ slug: 'bread', title: 'Bread', tags: [] }),
];

const button = (name: string) => screen.getByRole('button', { name });
const shown = () => screen.getAllByRole('link').map((card) => card.querySelector('.card-title')?.textContent);
const selected = () => ({
  pressed: screen.getAllByRole('button', { pressed: true }).map((chip) => chip.textContent),
  highlighted: screen.getAllByRole('button').filter((chip) => chip.classList.contains('chip-on')).map((chip) => chip.textContent),
});
const only = (name: string) => ({ pressed: [name], highlighted: [name] });

describe('TagFilter', () => {
  it('starts with every Recipe and All selected', () => {
    render(<TagFilter recipes={recipes} />);
    expect(shown()).toEqual(['Tacos', 'Pozole', 'Omelette', 'Bread']);
    expect(selected()).toEqual(only('All'));
  });

  it('offers All, then each Tag once', () => {
    render(<TagFilter recipes={recipes} />);
    expect(screen.getByRole('group', { name: 'Filter by tag' })).not.toBeNull();
    expect(screen.getAllByRole('button').map((chip) => chip.textContent)).toEqual(['All', 'Mexican', 'Weeknight']);
  });

  it('shows only the Recipes that carry the chosen Tag', () => {
    render(<TagFilter recipes={recipes} />);
    fireEvent.click(button('Mexican'));
    expect(shown()).toEqual(['Tacos', 'Pozole']);
    expect(selected()).toEqual(only('Mexican'));
  });

  it('replaces the chosen Tag with the next one', () => {
    render(<TagFilter recipes={recipes} />);
    fireEvent.click(button('Mexican'));
    fireEvent.click(button('Weeknight'));
    expect(shown()).toEqual(['Tacos', 'Omelette']);
    expect(selected()).toEqual(only('Weeknight'));
  });

  it('changes nothing when the selected Tag is pressed again', () => {
    render(<TagFilter recipes={recipes} />);
    fireEvent.click(button('Mexican'));
    fireEvent.click(button('Mexican'));
    expect(shown()).toEqual(['Tacos', 'Pozole']);
    expect(selected()).toEqual(only('Mexican'));
  });

  it('shows every Recipe again, in the same order, on All', () => {
    render(<TagFilter recipes={recipes} />);
    fireEvent.click(button('Weeknight'));
    fireEvent.click(button('All'));
    expect(shown()).toEqual(['Tacos', 'Pozole', 'Omelette', 'Bread']);
    expect(selected()).toEqual(only('All'));
  });

  it('leaves the address alone', () => {
    render(<TagFilter recipes={recipes} />);
    const before = window.location.href;
    fireEvent.click(button('Mexican'));
    expect(window.location.href).toBe(before);
  });

  it('has no buttons when no Recipe has a Tag', () => {
    render(<TagFilter recipes={[makeRecipe({ title: 'Bread', tags: [] })]} />);
    expect(screen.queryByRole('group')).toBeNull();
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(shown()).toEqual(['Bread']);
  });
});
