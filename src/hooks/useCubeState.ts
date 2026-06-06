import { useCallback } from 'react';
import { useCubeStore, type FaceName, type FaceGrid, type CubeState } from '../stores/cubeStore';
import { validateCubeState } from '../utils/kociemba';

export function useCubeState() {
  const store = useCubeStore();

  const setFace = useCallback(
    (face: FaceName, colors: FaceGrid) => {
      store.setFaceColors(face, colors);
    },
    [store]
  );

  const reset = useCallback(() => {
    store.resetCube();
  }, [store]);

  const shuffle = useCallback(
    (moves?: number) => {
      store.shuffleCube(moves);
    },
    [store]
  );

  const isValid = useCallback((): boolean => {
    return validateCubeState(store.cubeState);
  }, [store.cubeState]);

  const getFaceString = useCallback(
    (face: FaceName): string => {
      return store.cubeState[face].join('');
    },
    [store.cubeState]
  );

  const getAllFaces = useCallback((): CubeState => {
    return { ...store.cubeState };
  }, [store.cubeState]);

  return {
    cubeState: store.cubeState,
    setFace,
    reset,
    shuffle,
    isValid,
    getFaceString,
    getAllFaces,
  };
}
