/** PlayerController: pointer-lock FPS controls driving the physics AABB. */

import * as THREE from 'three';
import type { VoxelStore } from '../voxel/store';
import {
  EYE_HEIGHT,
  FLY_SPEED,
  GRAVITY,
  JUMP_VELOCITY,
  SPRINT_SPEED,
  WALK_SPEED,
  collide,
} from './physics';
import {
  createWalkBobState,
  sampleCameraBob,
  stepWalkBob,
  type WalkBobState,
} from './viewmodel';

export class PlayerController {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = false;
  fly = false;
  sensitivity = 0.0025;
  /** Optional ocean surface height; enables gentle buoyancy and Space swimming below it. */
  waterLevel: number | null = null;
  walkBob: WalkBobState = createWalkBobState();
  private keys = new Set<string>();

  constructor(
    private canvas: HTMLCanvasElement,
    private camera: THREE.PerspectiveCamera,
    private store: VoxelStore,
    spawn?: THREE.Vector3,
  ) {
    if (spawn) this.pos.copy(spawn);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    this.applyCamera();
  }

  setSensitivity(s: number): void {
    this.sensitivity = s;
  }

  dispose(): void {
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    this.keys.clear();
  }

  private onMouseMove = (e: MouseEvent): void => {
    if (document.pointerLockElement !== this.canvas) return;
    this.yaw -= e.movementX * this.sensitivity;
    this.pitch -= e.movementY * this.sensitivity;
    const limit = Math.PI / 2 - 0.01;
    if (this.pitch > limit) this.pitch = limit;
    if (this.pitch < -limit) this.pitch = -limit;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'KeyF') {
      this.fly = !this.fly;
      this.vel.y = 0;
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  update(dt: number): void {
    if (dt > 0) {
      const k = this.keys;
      const inWater = this.waterLevel !== null && this.pos.y < this.waterLevel + 0.15;
      const atSurface = this.waterLevel !== null && this.pos.y >= this.waterLevel - 0.35;
      const fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
      const strafe = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      const sprint = k.has('ControlLeft') || k.has('ControlRight');
      const baseSpeed = this.fly ? FLY_SPEED : sprint ? SPRINT_SPEED : WALK_SPEED;
      const speed = !this.fly && inWater ? baseSpeed * 0.78 : baseSpeed;

      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      let mx = -sin * fwd + cos * strafe;
      let mz = -cos * fwd - sin * strafe;
      const len = Math.hypot(mx, mz);
      if (len > 1) {
        mx /= len;
        mz /= len;
      }
      this.vel.x = mx * speed;
      this.vel.z = mz * speed;

      if (this.fly) {
        const up =
          (k.has('Space') ? 1 : 0) -
          (k.has('ShiftLeft') || k.has('ShiftRight') ? 1 : 0);
        this.vel.y = up * speed;
      } else if (inWater) {
        // Gentle water drag & swimming: hold Space to rise; leap cleanly out at the surface.
        if (k.has('Space')) {
          this.vel.y = atSurface ? 10.8 : 5.5;
        } else {
          this.vel.y -= GRAVITY * 0.22 * dt;
          if (this.vel.y < -2.6) this.vel.y = -2.6;
        }
      } else {
        this.vel.y -= GRAVITY * dt;
        if (k.has('Space') && this.onGround) this.vel.y = JUMP_VELOCITY;
      }

      const prevX = this.pos.x;
      const prevZ = this.pos.z;
      const r = collide(this.store, this.pos, this.vel, dt);
      this.pos.set(r.pos.x, r.pos.y, r.pos.z);
      this.vel.set(r.vel.x, r.vel.y, r.vel.z);
      this.onGround = r.onGround;

      const movedSpeed = Math.hypot(this.pos.x - prevX, this.pos.z - prevZ) / dt;
      stepWalkBob(this.walkBob, movedSpeed, this.onGround, this.fly, dt);
    }
    this.applyCamera();
  }

  private applyCamera(): void {
    const bob = sampleCameraBob(this.walkBob);
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    this.camera.position.set(
      this.pos.x + cos * bob.x,
      this.pos.y + EYE_HEIGHT + bob.y,
      this.pos.z - sin * bob.x,
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, bob.roll);
  }
}
