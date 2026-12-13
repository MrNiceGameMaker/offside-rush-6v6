import React, { useEffect, useRef, useState } from 'react';
import { ControlState, Vec2 } from '../engine/types';
import { JOYSTICK_TRAVEL, type GameSettings } from '../gameSettings';

export type TouchAction = 'press' | 'release' | 'cancel';

interface MobileControlsProps {
  rotated90: boolean;
  moveSide: GameSettings['moveSide'];
  sensitivity: GameSettings['sensitivity'];
  actionLabel: ControlState['actionLabel'];
  isShooting: boolean;
  coachingHold?: boolean;
  shotPower: number;
  onMoveChange: (v: Vec2) => void;
  onActionChange: (action: TouchAction) => void;
  onQuickBurst: (dir: Vec2) => void;
}

interface JoystickPointer {
  id: number;
  origin: Vec2;
  runDirection: Vec2 | null;
}

const NEUTRAL_MOVE: Vec2 = { x: 0, y: 0 };

function gamePoint(x: number, y: number, rotated90: boolean): Vec2 {
  return rotated90 ? { x: y, y: -x } : { x, y };
}

function capturePointer(event: React.PointerEvent<HTMLElement>): void {
  event.preventDefault();
  try {
    event.currentTarget.setPointerCapture(event.pointerId);
  } catch {
    // The browser may already have released an interrupted touch.
  }
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  rotated90,
  moveSide,
  sensitivity,
  actionLabel,
  isShooting,
  coachingHold,
  shotPower,
  onMoveChange,
  onActionChange,
  onQuickBurst,
}) => {
  const movePointer = useRef<JoystickPointer | null>(null);
  const actionPointer = useRef<number | null>(null);
  const lastLift = useRef<{ time: number; position: Vec2; direction: Vec2 } | null>(null);
  const [stick, setStick] = useState<{ origin: Vec2; direction: Vec2 } | null>(null);
  const [actionPressed, setActionPressed] = useState(false);
  const travel = JOYSTICK_TRAVEL[sensitivity];

  useEffect(() => {
    const resetInput = () => {
      onMoveChange(NEUTRAL_MOVE);
      onActionChange('cancel');
    };
    const handleBlur = () => {
      movePointer.current = null;
      actionPointer.current = null;
      lastLift.current = null;
      setStick(null);
      setActionPressed(false);
      resetInput();
    };
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('blur', handleBlur);
      resetInput();
    };
  }, [onMoveChange, onActionChange]);

  const handleMoveDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || movePointer.current) return;
    capturePointer(event);

    const touch = gamePoint(event.clientX, event.clientY, rotated90);
    const lifted = lastLift.current;
    lastLift.current = null;
    let direction = NEUTRAL_MOVE;

    // A quick retap near the last drag triggers a burst in the same direction.
    if (
      lifted &&
      performance.now() - lifted.time <= 380 &&
      Math.hypot(touch.x - lifted.position.x, touch.y - lifted.position.y) <= 95
    ) {
      const scale = 0.9 / Math.hypot(lifted.direction.x, lifted.direction.y);
      direction = { x: lifted.direction.x * scale, y: lifted.direction.y * scale };
      onQuickBurst(lifted.direction);
    }

    const origin = {
      x: touch.x - direction.x * travel,
      y: touch.y - direction.y * travel,
    };
    const rect = event.currentTarget.getBoundingClientRect();
    const zoneOrigin = gamePoint(rotated90 ? rect.right : rect.left, rect.top, rotated90);

    movePointer.current = { id: event.pointerId, origin, runDirection: null };
    setStick({
      origin: { x: origin.x - zoneOrigin.x, y: origin.y - zoneOrigin.y },
      direction,
    });
    onMoveChange(direction);
  };

  const handleMoveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const pointer = movePointer.current;
    if (pointer?.id !== event.pointerId) return;

    const touch = gamePoint(event.clientX, event.clientY, rotated90);
    const dx = touch.x - pointer.origin.x;
    const dy = touch.y - pointer.origin.y;
    const radius = Math.max(travel, Math.hypot(dx, dy));
    const direction = { x: dx / radius, y: dy / radius };

    if (Math.hypot(direction.x, direction.y) >= 0.35) pointer.runDirection = direction;
    setStick((current) => (current ? { ...current, direction } : null));
    onMoveChange(direction);
  };

  const handleMoveEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const pointer = movePointer.current;
    if (pointer?.id !== event.pointerId) return;
    if (event.type === 'pointerup' && pointer.runDirection) {
      lastLift.current = {
        time: performance.now(),
        position: gamePoint(event.clientX, event.clientY, rotated90),
        direction: pointer.runDirection,
      };
    }
    movePointer.current = null;
    setStick(null);
    onMoveChange(NEUTRAL_MOVE);
  };

  const handleActionDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || actionPointer.current !== null) return;
    capturePointer(event);
    actionPointer.current = event.pointerId;
    setActionPressed(true);
    onActionChange('press');
  };

  const handleActionEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (actionPointer.current !== event.pointerId) return;
    actionPointer.current = null;
    setActionPressed(false);
    onActionChange(event.type === 'pointerup' ? 'release' : 'cancel');
  };

  const direction = stick?.direction ?? NEUTRAL_MOVE;
  const isAerial = actionLabel === 'Header' || actionLabel === 'Bicycle';
  const ringCircumference = 2 * Math.PI * 48;
  const ringOffset = ringCircumference * (1 - Math.min(1, Math.max(0, shotPower)));

  return (
    <div className={`mobile-controls ${moveSide === 'right' ? 'move-on-right' : ''}`}>
      <div
        className="joystick-touch-zone"
        onPointerDown={handleMoveDown}
        onPointerMove={handleMoveDrag}
        onPointerUp={handleMoveEnd}
        onPointerCancel={handleMoveEnd}
        onLostPointerCapture={handleMoveEnd}
      >
        <div
          className={`joystick-base ${stick ? 'active' : ''}`}
          style={
            stick
              ? ({
                  '--stick-x': `${stick.origin.x}px`,
                  '--stick-y': `${stick.origin.y}px`,
                } as React.CSSProperties)
              : undefined
          }
        >
          <div
            className="joystick-knob"
            style={{ left: `${50 + 29 * direction.x}%`, top: `${50 + 29 * direction.y}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        className="action-touch-zone"
        onPointerDown={handleActionDown}
        onPointerUp={handleActionEnd}
        onPointerCancel={handleActionEnd}
        onLostPointerCapture={handleActionEnd}
        onClick={(event) => {
          // Keyboard and assistive technology activate the button without a pointer.
          if (event.detail === 0 && actionPointer.current === null) {
            onActionChange('press');
            onActionChange('release');
          }
        }}
      >
        <span
          className={`action-btn ${actionPressed ? 'pressed' : ''} ${isShooting ? 'shooting' : ''} ${
            isAerial ? 'aerial' : ''
          }`}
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
          <span>{coachingHold ? 'Hold' : isShooting ? 'Release' : actionLabel}</span>
        </span>
      </button>
    </div>
  );
};
