import { useState } from 'react';
import { loadGoal, saveGoal } from '../books';

export function useGoal() {
  const [goal, setGoal] = useState<number | null>(loadGoal);
  const set = (n: number) => {
    setGoal(n);
    saveGoal(n);
  };
  const clear = () => {
    setGoal(null);
    saveGoal(null);
  };
  return { goal, set, clear };
}
