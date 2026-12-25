export interface Spring {
  value: number;
  speed: number;
  target: number;
  readonly stiffness: number;
  readonly damping: number;
}

export const createSpring = (value: number, stiffness: number, damping: number): Spring =>
  ({ value, speed: 0, target: value, stiffness, damping });

/** Advances the spring in short steps, so a slow frame cannot make it explode, and lands exactly on the target. */
export function stepSpring(spring: Spring, seconds: number, instant = false): void {
  if (instant) {
    spring.value = spring.target;
    spring.speed = 0;
    return;
  }
  const steps = Math.max(1, Math.ceil(seconds / 0.008));
  const dt = seconds / steps;
  for (let i = 0; i < steps; i += 1) {
    spring.speed += (spring.stiffness * (spring.target - spring.value) - spring.damping * spring.speed) * dt;
    spring.value += spring.speed * dt;
  }
  if (Math.abs(spring.target - spring.value) < 0.0005 && Math.abs(spring.speed) < 0.004) {
    spring.value = spring.target;
    spring.speed = 0;
  }
}
