import type { Dispatch, SetStateAction } from 'react';

type TextKey<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T] & string;

// Gives the props that tie an input to a text field of a form's state, by its name.
export const textFieldBinder =
  <T extends object>(fields: T, setFields: Dispatch<SetStateAction<T>>) =>
  (name: TextKey<T>) => ({
    id: name,
    name,
    className: 'input',
    value: fields[name] as string,
    onChange: (event: { target: { value: string } }) => setFields((f) => ({ ...f, [name]: event.target.value })),
  });
