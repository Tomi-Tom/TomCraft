/**
 * @file aabb.ts
 * @description Axis-aligned bounding box helpers: build from center, intersection test, point containment
 * @author Tomi-Tom
 */

import type { Vec3 } from './vector3';

export interface AABB {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export function aabbFromCenter(pos: Vec3, w: number, h: number, d: number): AABB {
  const hw = w / 2;
  const hd = d / 2;
  return {
    minX: pos.x - hw,
    minY: pos.y,
    minZ: pos.z - hd,
    maxX: pos.x + hw,
    maxY: pos.y + h,
    maxZ: pos.z + hd,
  };
}

export function aabbIntersects(a: AABB, b: AABB): boolean {
  return (
    a.minX < b.maxX &&
    a.maxX > b.minX &&
    a.minY < b.maxY &&
    a.maxY > b.minY &&
    a.minZ < b.maxZ &&
    a.maxZ > b.minZ
  );
}

export function aabbContainsPoint(box: AABB, p: Vec3): boolean {
  return (
    p.x >= box.minX &&
    p.x <= box.maxX &&
    p.y >= box.minY &&
    p.y <= box.maxY &&
    p.z >= box.minZ &&
    p.z <= box.maxZ
  );
}
