export function continueTouchAimPoint(pointerPoint, touchStartPoint, savedAimPoint){
  return {
    x:savedAimPoint.x+pointerPoint.x-touchStartPoint.x,
    z:savedAimPoint.z+pointerPoint.z-touchStartPoint.z
  };
}

export function getTouchAimDirection(startDirection, startPoint, pointerPoint, cuePoint, sensitivity){
  const startX=startPoint.x-cuePoint.x,startZ=startPoint.z-cuePoint.z;
  const pointerX=pointerPoint.x-cuePoint.x,pointerZ=pointerPoint.z-cuePoint.z;
  const aimAngle=Math.atan2(startDirection.z,startDirection.x);
  if(Math.hypot(pointerX,pointerZ)<=.02)return startDirection;
  const startAngle=Math.hypot(startX,startZ)<=.02?aimAngle:Math.atan2(startZ,startX);
  const pointerAngle=Math.atan2(pointerZ,pointerX);
  const delta=Math.atan2(Math.sin(pointerAngle-startAngle),Math.cos(pointerAngle-startAngle));
  const angle=aimAngle+delta*sensitivity;
  return {x:Math.cos(angle),z:Math.sin(angle)};
}
