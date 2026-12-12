import { useState } from 'react';
import { useImageBatchInput } from '../../hooks/useImageInput';
import type { TryOnOptionalReferenceRole } from '../../types/tryOnRecipe';
import { MAX_CLOTHING_IMAGES } from './types';

export function useTryOnUploads(
  demo: boolean,
  setPerson: (file: File) => void,
  addClothing: (files: File[]) => void,
  setReference: (role: TryOnOptionalReferenceRole, file: File | null) => void,
  setError: (message: string | null) => void,
) {
  const [isDraggingOver, setDragging] = useState(false);
  const { add, validating } = useImageBatchInput(setError, demo);
  const person = (files: File[]) => add(files.slice(0, 1), ([file]) => setPerson(file));
  const clothing = (files: File[]) => add(files.slice(0, MAX_CLOTHING_IMAGES), addClothing);
  const change =
    (accept: (files: File[]) => void) => (event: React.ChangeEvent<HTMLInputElement>) => {
      accept(Array.from(event.target.files ?? []));
      event.target.value = '';
    };
  const drop = (accept: (files: File[]) => void) => (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    accept(Array.from(event.dataTransfer.files));
  };
  return {
    validating,
    isDraggingOver,
    handlePersonFileChange: change(person),
    handleClothingFileChange: change(clothing),
    handleDropPerson: drop(person),
    handleDropClothing: drop(clothing),
    handleDragOver: (event: React.DragEvent) => {
      event.preventDefault();
      setDragging(true);
    },
    handleDragLeave: () => setDragging(false),
    handleReferenceChange: (role: TryOnOptionalReferenceRole, file: File | null) => {
      if (file) add([file], () => setReference(role, file));
      else setReference(role, null);
    },
  };
}
