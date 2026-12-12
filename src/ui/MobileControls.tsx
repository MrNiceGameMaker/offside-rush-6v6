import React, { useEffect, useRef, useState } from 'react';
import { ControlState, Vec2 } from '../engine/types';

interface MobileControlsProps {
  visible: boolean;
  rotated90?: boolean;
  actionLabel: ControlState['actionLabel'];
  isShooting: boolean;
  shotPower: number;
  onMoveChange: (v: Vec2) => void;
  onActionChange: (down: boolean) => void;
  onQuickBurst?: (dir: Vec2) => void;
}

const JOYSTICK_MAX_RADIUS = 48;

export const MobileControls: React.FC<MobileControlsProps> = ({
  visible,
  rotated90 = false,
  actionLabel,
  isShooting,
  shotPower,
  onMoveChange,
  onActionChange,
  onQuickBurst,
}) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const originRef = useRef<Vec2 | null>(null);
  const lastRunDirRef = useRef<Vec2 | null>(null);
  const lastLiftTimeRef = useRef<number>(0);
  const lastLiftPosRef = useRef<Vec2 | null>(null);

  const [stickOrigin, setStickOrigin] = useState<Vec2 | null>(null);
  const [knobOffset, setKnobOffset] = useState<Vec2>({ x: 0, y: 0 });
  const [actionPressed, setActionPressed] = useState(false);

  // CRITICAL: Reset pointer & input state whenever controls hide (e.g. after a Goal or Halftime!)
  // Prevents stale activePointerId from permanently freezing the joystick.
  useEffect(() => {
    if (!visible) {
      activePointerId.current = null;
      originRef.current = null;
      setStickOrigin(null);
      setKnobOffset({ x: 0, y: 0 });
      setActionPressed(false);
      onMoveChange({ x: 0, y: 0 });
      onActionChange(false);
    }
  }, [visible, onMoveChange, onActionChange]);

  if (!visible) return null;

  const toLocalDelta = (clientX: number, clientY: number, origin: Vec2): Vec2 => {
    const rawDx = clientX - origin.x;
    const rawDy = clientY - origin.y;
    // When app is CSS-rotated 90deg clockwise in portrait mode, remap screen axes to game axes
    return rotated90 ? { x: rawDy, y: -rawDx } : { x: rawDx, y: rawDy };
  };

  const updateStick = (clientX: number, clientY: number) => {
    const origin = originRef.current;
    if (!origin) return;
    let { x: dx, y: dy } = toLocalDelta(clientX, clientY, origin);
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_MAX_RADIUS) {
      dx = (dx / dist) * JOYSTICK_MAX_RADIUS;
      dy = (dy / dist) * JOYSTICK_MAX_RADIUS;
    }
    const nx = dx / JOYSTICK_MAX_RADIUS;
    const ny = dy / JOYSTICK_MAX_RADIUS;
    setKnobOffset({ x: dx, y: dy });
    onMoveChange({ x: nx, y: ny });

    if (Math.hypot(nx, ny) >= 0.35) {
      lastRunDirRef.current = { x: nx, y: ny };
    }
  };

  const resetStick = () => {
    activePointerId.current = null;
    originRef.current = null;
    setStickOrigin(null);
    setKnobOffset({ x: 0, y: 0 });
    onMoveChange({ x: 0, y: 0 });
  };

  const handleZoneDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== null) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    activePointerId.current = e.pointerId;

    const now = performance.now();
    const prevLift = lastLiftTimeRef.current;
    const prevPos = lastLiftPosRef.current;
    const prevDir = lastRunDirRef.current;

    let triggeredBurst = false;
    // Lift-and-Tap Mobile BURST: lift thumb and tap back near the same spot within 380ms -> BURST!
    if (
      onQuickBurst &&
      prevDir &&
      prevPos &&
      now - prevLift <= 380 &&
      Math.hypot(e.clientX - prevPos.x, e.clientY - prevPos.y) <= 95
    ) {
      onQuickBurst(prevDir);
      lastLiftTimeRef.current = 0;
      triggeredBurst = true;
    }

    const rect = zoneRef.current?.getBoundingClientRect();

    if (triggeredBurst && prevDir) {
      // Keep the virtual stick offset behind the thumb along prevDir so running NEVER stops after Burst!
      const mag = Math.max(0.01, Math.hypot(prevDir.x, prevDir.y));
      const nx = prevDir.x / mag;
      const ny = prevDir.y / mag;
      const pushDist = JOYSTICK_MAX_RADIUS * 0.9;
      const screenShiftX = rotated90 ? -ny * pushDist : nx * pushDist;
      const screenShiftY = rotated90 ? nx * pushDist : ny * pushDist;

      const virtualOriginClientX = e.clientX - screenShiftX;
      const virtualOriginClientY = e.clientY - screenShiftY;
      originRef.current = { x: virtualOriginClientX, y: virtualOriginClientY };

      let localOrigin: Vec2 | null = null;
      if (rect) {
        if (rotated90) {
          localOrigin = {
            x: virtualOriginClientY - rect.top,
            y: rect.right - virtualOriginClientX,
          };
        } else {
          localOrigin = {
            x: virtualOriginClientX - rect.left,
            y: virtualOriginClientY - rect.top,
          };
        }
      }
      setStickOrigin(localOrigin);
      setKnobOffset({ x: nx * pushDist, y: ny * pushDist });
      onMoveChange({ x: nx * 0.9, y: ny * 0.9 });
      return;
    }

    let localOrigin: Vec2 | null = null;
    if (rect) {
      if (rotated90) {
        localOrigin = {
          x: e.clientY - rect.top,
          y: rect.right - e.clientX,
        };
      } else {
        localOrigin = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      }
    }

    originRef.current = { x: e.clientX, y: e.clientY };
    setStickOrigin(localOrigin);
    setKnobOffset({ x: 0, y: 0 });
    onMoveChange({ x: 0, y: 0 });
  };

  const handleZoneMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const handleZoneUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    lastLiftTimeRef.current = performance.now();
    lastLiftPosRef.current = { x: e.clientX, y: e.clientY };
    resetStick();
  };

  const handleActionDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setActionPressed(true);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore on unsupported browsers
      }
    }
    onActionChange(true);
  };

  const handleActionUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setActionPressed(false);
    onActionChange(false);
  };

  const isAerial = actionLabel === 'Header' || actionLabel === 'Bicycle';
  const ringCircumference = 2 * Math.PI * 48;
  const ringOffset = ringCircumference * (1 - Math.min(1, Math.max(0, shotPower)));

  return (
    <div className="mobile-controls" aria-label="Mobile Landscape Controls">
      <div
        ref={zoneRef}
        className="joystick-touch-zone"
        onPointerDown={handleZoneDown}
        onPointerMove={handleZoneMove}
        onPointerUp={handleZoneUp}
        onPointerCancel={handleZoneUp}
        onLostPointerCapture={handleZoneUp}
      >
        <div
          className={`joystick-base ${stickOrigin ? 'active' : ''}`}
          style={
            stickOrigin
              ? {
                  left: `${stickOrigin.x - 58}px`,
                  top: `${stickOrigin.y - 58}px`,
                  bottom: 'auto',
                }
              : undefined
          }
        >
          <div
            className="joystick-knob"
            style={{
              transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            }}
          />
        </div>
      </div>

      <button
        type="button"
        className={`action-btn ${actionPressed ? 'pressed' : ''} ${isShooting ? 'shooting' : ''} ${
          isAerial ? 'aerial' : ''
        }`}
        onPointerDown={handleActionDown}
        onPointerUp={handleActionUp}
        onPointerCancel={handleActionUp}
        onLostPointerCapture={handleActionUp}
      >
        {isShooting && (
          <svg className="action-charge-ring" viewBox="0 0 108 108" aria-hidden="true">
            <circle
              cx="54"
              cy="54"
              r="48"
              fill="none"
              stroke="rgba(255,255,255,0.25)"
              strokeWidth="6"
            />
            <circle
              cx="54"
              cy="54"
              r="48"
              fill="none"
              stroke="#facc15"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 54 54)"
            />
          </svg>
        )}
        <span className="action-btn-label">{isShooting ? 'Release' : actionLabel}</span>
      </button>
    </div>
  );
};
