export function continueTouchAimPoint(pointerPoint, touchStartPoint, savedAimPoint){
  return {
    x:savedAimPoint.x+pointerPoint.x-touchStartPoint.x,
    z:savedAimPoint.z+pointerPoint.z-touchStartPoint.z
  };
}
