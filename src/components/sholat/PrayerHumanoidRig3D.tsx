"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  RIG_DIMENSIONS,
  type PrayerGender,
  type PrayerJointPose,
  type PrayerStage,
  type Vec3Tuple,
} from "@/types/prayer";
import {
  getFingerGeometry,
  getHandPalmGeometry,
  getJointSphereGeometry,
  getMukenahCapeGeometry,
  getMukenahChinWrapGeometry,
  getMukenahFullGamisGeometry,
  getMukenahHoodGeometry,
  getMukenahSkirtSegmentGeometry,
  getPeciGeometry,
  getSarungUpperWrapGeometry,
  getSculptedFootGeometry,
  getSculptedHeadGeometry,
  getSculptedLimbGeometry,
  getSculptedPelvisGeometry,
  getSculptedTorsoGeometry,
} from "@/lib/prayerGeometryCache";

interface PrayerHumanoidRig3DProps {
  stage: PrayerStage;
  gender: PrayerGender;
}

type PoseWithOptionalWrists = PrayerJointPose & {
  leftWrist?: Vec3Tuple;
  rightWrist?: Vec3Tuple;
};

interface MutableRigPose extends PrayerJointPose {
  leftWrist: Vec3Tuple;
  rightWrist: Vec3Tuple;
}

const ZERO_VEC3: Vec3Tuple = [0, 0, 0];

function cloneVec3(v: Vec3Tuple): Vec3Tuple {
  return [v[0], v[1], v[2]];
}

function clonePose(pose: PoseWithOptionalWrists): MutableRigPose {
  return {
    pelvisPosY: pose.pelvisPosY,
    pelvisPosZ: pose.pelvisPosZ,
    pelvis: cloneVec3(pose.pelvis),
    torso: cloneVec3(pose.torso),
    neckHead: cloneVec3(pose.neckHead),
    leftShoulder: cloneVec3(pose.leftShoulder),
    leftElbow: cloneVec3(pose.leftElbow),
    leftWrist: cloneVec3(pose.leftWrist ?? ZERO_VEC3),
    rightShoulder: cloneVec3(pose.rightShoulder),
    rightElbow: cloneVec3(pose.rightElbow),
    rightWrist: cloneVec3(pose.rightWrist ?? ZERO_VEC3),
    rightIndexFinger: pose.rightIndexFinger,
    leftHip: cloneVec3(pose.leftHip),
    leftKnee: cloneVec3(pose.leftKnee),
    leftAnkle: cloneVec3(pose.leftAnkle),
    rightHip: cloneVec3(pose.rightHip),
    rightKnee: cloneVec3(pose.rightKnee),
    rightAnkle: cloneVec3(pose.rightAnkle),
  };
}

function dampTuple(
  current: Vec3Tuple,
  target: Vec3Tuple,
  lambda: number,
  delta: number
): void {
  current[0] = THREE.MathUtils.damp(current[0], target[0], lambda, delta);
  current[1] = THREE.MathUtils.damp(current[1], target[1], lambda, delta);
  current[2] = THREE.MathUtils.damp(current[2], target[2], lambda, delta);
}

function smoothstep01(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function computeSalamYaw(clockSec: number): number {
  const t = clockSec % 4.5;
  if (t < 1.4) {
    return -0.78 * smoothstep01(t / 1.4);
  }
  if (t < 2.2) {
    return -0.78 * (1 - smoothstep01((t - 1.4) / 0.8));
  }
  if (t < 3.6) {
    return 0.78 * smoothstep01((t - 2.2) / 1.4);
  }
  return 0.78 * (1 - smoothstep01((t - 3.6) / 0.9));
}

const PALETTE = {
  skin: "#D7A986",
  brow: "#36271D",
  peci: "#1C1917",
  bajuKoko: "#F5F1E8",
  bajuTrim: "#DDD4C1",
  sarung: "#214B34",
  sarungAccent: "#C9A66B",
  trousers: "#272A2E",
  mukenah: "#FBF8F1",
  mukenahBorder: "#215E3C",
  mukenahGold: "#9A5B1D",
} as const;

export function PrayerHumanoidRig3D({
  stage,
  gender,
}: PrayerHumanoidRig3DProps) {
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const neckHeadRef = useRef<THREE.Group>(null);
  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const leftWristRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);
  const rightWristRef = useRef<THREE.Group>(null);
  const rightIndexFingerRef = useRef<THREE.Group>(null);
  const rightOtherFingersRef = useRef<THREE.Group>(null);
  const leftHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const leftAnkleRef = useRef<THREE.Group>(null);
  const rightHipRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const rightAnkleRef = useRef<THREE.Group>(null);

  const initialPose = useMemo(
    () => clonePose(stage.poses[gender] as PoseWithOptionalWrists),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const currentPoseRef = useRef<MutableRigPose>(initialPose);
  const prevStageIdRef = useRef<string>(stage.id);
  const salamClockRef = useRef<number>(0);

  // Cached procedural geometries
  const geos = useMemo(() => {
    const {
      torsoHeight,
      neckHeight,
      headRadius,
      upperArmLength,
      forearmLength,
      kneeToHip,
      ankleToKnee,
      footSoleHeight,
      handLength,
    } = RIG_DIMENSIONS;

    return {
      pelvisMale: getSculptedPelvisGeometry("male"),
      pelvisFemale: getSculptedPelvisGeometry("female"),
      torsoMale: getSculptedTorsoGeometry("male", torsoHeight),
      torsoFemale: getSculptedTorsoGeometry("female", torsoHeight),
      mukenahCape: getMukenahCapeGeometry(torsoHeight),
      mukenahFullGamis: getMukenahFullGamisGeometry(RIG_DIMENSIONS.standingPelvisY),
      neck: getSculptedLimbGeometry(0.044, 0.048, neckHeight + 0.015),
      head: getSculptedHeadGeometry(headRadius),
      peci: getPeciGeometry(headRadius),
      mukenahHood: getMukenahHoodGeometry(headRadius),
      mukenahChin: getMukenahChinWrapGeometry(headRadius),
      shoulderJoint: getJointSphereGeometry(0.046),
      elbowJoint: getJointSphereGeometry(0.036),
      wristJoint: getJointSphereGeometry(0.024),
      hipJoint: getJointSphereGeometry(0.056),
      kneeJoint: getJointSphereGeometry(0.048),
      ankleJoint: getJointSphereGeometry(0.036),
      upperArmSleeveMale: getSculptedLimbGeometry(0.046, 0.038, upperArmLength),
      upperArmSleeveFemale: getSculptedLimbGeometry(
        0.054,
        0.048,
        upperArmLength
      ),
      forearmSleeveMale: getSculptedLimbGeometry(
        0.037,
        0.03,
        forearmLength * 0.72
      ),
      forearmSkin: getSculptedLimbGeometry(0.034, 0.024, forearmLength),
      forearmSleeveFemale: getSculptedLimbGeometry(0.046, 0.038, forearmLength),
      thighMale: getSculptedLimbGeometry(0.068, 0.052, kneeToHip),
      sarungUpper: getSarungUpperWrapGeometry(kneeToHip),
      mukenahSkirtUpper: getMukenahSkirtSegmentGeometry(
        0.088,
        0.082,
        kneeToHip
      ),
      shinMale: getSculptedLimbGeometry(0.05, 0.034, ankleToKnee),
      mukenahSkirtLower: getMukenahSkirtSegmentGeometry(
        0.078,
        0.068,
        ankleToKnee * 0.94
      ),
      foot: getSculptedFootGeometry(footSoleHeight),
      leftHand: getHandPalmGeometry(handLength, true),
      rightPalm: getHandPalmGeometry(handLength, false),
      finger: getFingerGeometry(handLength * 0.48, 0.0085),
    };
  }, []);

  // Apply initial pose immediately on mount so there is zero T-pose flash
  useLayoutEffect(() => {
    const p = currentPoseRef.current;
    if (pelvisRef.current) {
      pelvisRef.current.position.set(0, p.pelvisPosY, p.pelvisPosZ);
      pelvisRef.current.rotation.set(p.pelvis[0], p.pelvis[1], p.pelvis[2]);
    }
    if (torsoRef.current) {
      torsoRef.current.rotation.set(p.torso[0], p.torso[1], p.torso[2]);
    }
    if (neckHeadRef.current) {
      neckHeadRef.current.rotation.set(
        p.neckHead[0],
        p.neckHead[1],
        p.neckHead[2]
      );
    }
    if (leftShoulderRef.current) {
      leftShoulderRef.current.rotation.set(
        p.leftShoulder[0],
        p.leftShoulder[1],
        p.leftShoulder[2]
      );
    }
    if (leftElbowRef.current) {
      leftElbowRef.current.rotation.set(
        p.leftElbow[0],
        p.leftElbow[1],
        p.leftElbow[2]
      );
    }
    if (leftWristRef.current) {
      leftWristRef.current.rotation.set(
        p.leftWrist[0],
        p.leftWrist[1],
        p.leftWrist[2]
      );
    }
    if (rightShoulderRef.current) {
      rightShoulderRef.current.rotation.set(
        p.rightShoulder[0],
        p.rightShoulder[1],
        p.rightShoulder[2]
      );
    }
    if (rightElbowRef.current) {
      rightElbowRef.current.rotation.set(
        p.rightElbow[0],
        p.rightElbow[1],
        p.rightElbow[2]
      );
    }
    if (rightWristRef.current) {
      rightWristRef.current.rotation.set(
        p.rightWrist[0],
        p.rightWrist[1],
        p.rightWrist[2]
      );
    }
    if (leftHipRef.current) {
      leftHipRef.current.rotation.set(
        p.leftHip[0],
        p.leftHip[1],
        p.leftHip[2]
      );
    }
    if (leftKneeRef.current) {
      leftKneeRef.current.rotation.set(
        p.leftKnee[0],
        p.leftKnee[1],
        p.leftKnee[2]
      );
    }
    if (leftAnkleRef.current) {
      leftAnkleRef.current.rotation.set(
        p.leftAnkle[0],
        p.leftAnkle[1],
        p.leftAnkle[2]
      );
    }
    if (rightHipRef.current) {
      rightHipRef.current.rotation.set(
        p.rightHip[0],
        p.rightHip[1],
        p.rightHip[2]
      );
    }
    if (rightKneeRef.current) {
      rightKneeRef.current.rotation.set(
        p.rightKnee[0],
        p.rightKnee[1],
        p.rightKnee[2]
      );
    }
    if (rightAnkleRef.current) {
      rightAnkleRef.current.rotation.set(
        p.rightAnkle[0],
        p.rightAnkle[1],
        p.rightAnkle[2]
      );
    }
  }, []);

  // Zero-allocation 60 FPS pose interpolation loop
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const target = stage.poses[gender] as PoseWithOptionalWrists;
    const cur = currentPoseRef.current;

    if (stage.id !== prevStageIdRef.current) {
      prevStageIdRef.current = stage.id;
      if (stage.id === "salam") {
        salamClockRef.current = 0;
      }
    }

    let salamYaw = 0;
    if (stage.id === "salam") {
      salamClockRef.current = (salamClockRef.current + delta) % 4.5;
      salamYaw = computeSalamYaw(salamClockRef.current);
    }

    const lambda = 7.5;
    cur.pelvisPosY = THREE.MathUtils.damp(
      cur.pelvisPosY,
      target.pelvisPosY,
      lambda,
      delta
    );
    cur.pelvisPosZ = THREE.MathUtils.damp(
      cur.pelvisPosZ,
      target.pelvisPosZ,
      lambda,
      delta
    );
    cur.rightIndexFinger = THREE.MathUtils.damp(
      cur.rightIndexFinger,
      target.rightIndexFinger,
      9.0,
      delta
    );

    dampTuple(cur.pelvis, target.pelvis, lambda, delta);
    dampTuple(cur.torso, target.torso, lambda, delta);

    // Neck/Head: interpolate X & Z normally, Y adds Salam sweep when in Stage 10
    cur.neckHead[0] = THREE.MathUtils.damp(
      cur.neckHead[0],
      target.neckHead[0],
      lambda,
      delta
    );
    cur.neckHead[1] = THREE.MathUtils.damp(
      cur.neckHead[1],
      target.neckHead[1] + salamYaw,
      8.5,
      delta
    );
    cur.neckHead[2] = THREE.MathUtils.damp(
      cur.neckHead[2],
      target.neckHead[2],
      lambda,
      delta
    );

    dampTuple(cur.leftShoulder, target.leftShoulder, lambda, delta);
    dampTuple(cur.leftElbow, target.leftElbow, lambda, delta);
    dampTuple(cur.leftWrist, target.leftWrist ?? ZERO_VEC3, lambda, delta);
    dampTuple(cur.rightShoulder, target.rightShoulder, lambda, delta);
    dampTuple(cur.rightElbow, target.rightElbow, lambda, delta);
    dampTuple(cur.rightWrist, target.rightWrist ?? ZERO_VEC3, lambda, delta);
    dampTuple(cur.leftHip, target.leftHip, lambda, delta);
    dampTuple(cur.leftKnee, target.leftKnee, lambda, delta);
    dampTuple(cur.leftAnkle, target.leftAnkle, lambda, delta);
    dampTuple(cur.rightHip, target.rightHip, lambda, delta);
    dampTuple(cur.rightKnee, target.rightKnee, lambda, delta);
    dampTuple(cur.rightAnkle, target.rightAnkle, lambda, delta);

    if (pelvisRef.current) {
      pelvisRef.current.position.set(0, cur.pelvisPosY, cur.pelvisPosZ);
      pelvisRef.current.rotation.set(
        cur.pelvis[0],
        cur.pelvis[1],
        cur.pelvis[2]
      );
    }
    if (torsoRef.current) {
      torsoRef.current.rotation.set(cur.torso[0], cur.torso[1], cur.torso[2]);
    }
    if (neckHeadRef.current) {
      neckHeadRef.current.rotation.set(
        cur.neckHead[0],
        cur.neckHead[1],
        cur.neckHead[2]
      );
    }
    if (leftShoulderRef.current) {
      leftShoulderRef.current.rotation.set(
        cur.leftShoulder[0],
        cur.leftShoulder[1],
        cur.leftShoulder[2]
      );
    }
    if (leftElbowRef.current) {
      leftElbowRef.current.rotation.set(
        cur.leftElbow[0],
        cur.leftElbow[1],
        cur.leftElbow[2]
      );
    }
    if (leftWristRef.current) {
      leftWristRef.current.rotation.set(
        cur.leftWrist[0],
        cur.leftWrist[1],
        cur.leftWrist[2]
      );
    }
    if (rightShoulderRef.current) {
      rightShoulderRef.current.rotation.set(
        cur.rightShoulder[0],
        cur.rightShoulder[1],
        cur.rightShoulder[2]
      );
    }
    if (rightElbowRef.current) {
      rightElbowRef.current.rotation.set(
        cur.rightElbow[0],
        cur.rightElbow[1],
        cur.rightElbow[2]
      );
    }
    if (rightWristRef.current) {
      rightWristRef.current.rotation.set(
        cur.rightWrist[0],
        cur.rightWrist[1],
        cur.rightWrist[2]
      );
    }
    if (rightIndexFingerRef.current) {
      // 0 = curled gently toward palm (+rx), 1 = extended pointing toward Qibla (-rx slight lift)
      const fingerAngle = THREE.MathUtils.lerp(0.75, -0.22, cur.rightIndexFinger);
      rightIndexFingerRef.current.rotation.set(fingerAngle, 0, 0);
    }
    if (rightOtherFingersRef.current) {
      // During Tahiyat isyarat (rightIndexFinger -> 1), middle/ring/pinky tuck into a palm grip
      const otherAngle = THREE.MathUtils.lerp(0.18, 1.48, cur.rightIndexFinger);
      rightOtherFingersRef.current.rotation.set(otherAngle, 0, 0);
    }
    if (leftHipRef.current) {
      leftHipRef.current.rotation.set(
        cur.leftHip[0],
        cur.leftHip[1],
        cur.leftHip[2]
      );
    }
    if (leftKneeRef.current) {
      leftKneeRef.current.rotation.set(
        cur.leftKnee[0],
        cur.leftKnee[1],
        cur.leftKnee[2]
      );
    }
    if (leftAnkleRef.current) {
      leftAnkleRef.current.rotation.set(
        cur.leftAnkle[0],
        cur.leftAnkle[1],
        cur.leftAnkle[2]
      );
    }
    if (rightHipRef.current) {
      rightHipRef.current.rotation.set(
        cur.rightHip[0],
        cur.rightHip[1],
        cur.rightHip[2]
      );
    }
    if (rightKneeRef.current) {
      rightKneeRef.current.rotation.set(
        cur.rightKnee[0],
        cur.rightKnee[1],
        cur.rightKnee[2]
      );
    }
    if (rightAnkleRef.current) {
      rightAnkleRef.current.rotation.set(
        cur.rightAnkle[0],
        cur.rightAnkle[1],
        cur.rightAnkle[2]
      );
    }
  });

  const isMale = gender === "male";
  const isStandingStraight = stage.poses[gender].leftKnee[0] < 0.35;

  return (
    <group position={[0, RIG_DIMENSIONS.sajadahTopY, 0]}>
      {/* Pelvis Root */}
      <group ref={pelvisRef}>
        <mesh
          geometry={isMale ? geos.pelvisMale : geos.pelvisFemale}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={isMale ? PALETTE.sarung : PALETTE.mukenah}
            roughness={0.85}
          />
        </mesh>

        {/* Wide Unified Gamis Mukenah Skirt covering legs & feet to sajadah when standing */}
        {!isMale && isStandingStraight && (
          <group>
            <mesh geometry={geos.mukenahFullGamis} castShadow receiveShadow>
              <meshStandardMaterial color={PALETTE.mukenah} roughness={0.85} />
            </mesh>
            <mesh
              position={[0, -RIG_DIMENSIONS.standingPelvisY + 0.02, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              scale={[1.08, 0.92, 1]}
            >
              <torusGeometry args={[0.292, 0.0045, 8, 36]} />
              <meshStandardMaterial color={PALETTE.mukenahGold} roughness={0.72} />
            </mesh>
          </group>
        )}

        {/* Torso */}
        <group
          ref={torsoRef}
          position={[0, RIG_DIMENSIONS.pelvisToTorsoPivot, 0]}
        >
          {isMale ? (
            <group>
              <mesh geometry={geos.torsoMale} castShadow receiveShadow>
                <meshStandardMaterial
                  color={PALETTE.bajuKoko}
                  roughness={0.82}
                />
              </mesh>
              {/* Baju Koko Collar & Front Placket */}
              <mesh
                position={[0, RIG_DIMENSIONS.torsoHeight - 0.11, 0.106]}
                castShadow
              >
                <boxGeometry args={[0.032, 0.18, 0.012]} />
                <meshStandardMaterial color={PALETTE.bajuTrim} roughness={0.78} />
              </mesh>
              <mesh
                position={[0, RIG_DIMENSIONS.torsoHeight - 0.005, 0]}
                castShadow
              >
                <cylinderGeometry args={[0.064, 0.068, 0.036, 20]} />
                <meshStandardMaterial color={PALETTE.bajuKoko} roughness={0.82} />
              </mesh>
            </group>
          ) : (
            <group>
              <mesh geometry={geos.torsoFemale} castShadow receiveShadow>
                <meshStandardMaterial color={PALETTE.mukenah} roughness={0.84} />
              </mesh>
              {/* Draped Upper Mukenah Cape (Atasan) */}
              <mesh geometry={geos.mukenahCape} castShadow receiveShadow>
                <meshStandardMaterial color={PALETTE.mukenah} roughness={0.84} />
              </mesh>
              {/* Subtle Emerald Embroidery Hem on Mukenah Cape */}
              <group position={[0, -0.118, 0]} scale={[1.14, 1, 0.9]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.242, 0.0045, 8, 32]} />
                  <meshStandardMaterial
                    color={PALETTE.mukenahBorder}
                    roughness={0.7}
                  />
                </mesh>
              </group>
            </group>
          )}

          {/* Detached Head (Gap above torso/neck — non-living mannequin per adab syariat) */}
          <group
            ref={neckHeadRef}
            position={[0, RIG_DIMENSIONS.torsoHeight + 0.032, 0]}
          >
            {/* Head Cranium centered at y = RIG_DIMENSIONS.neckHeight (clean detached gap) */}
            <group position={[0, RIG_DIMENSIONS.neckHeight, 0]}>
              <mesh geometry={geos.head} castShadow receiveShadow>
                <meshStandardMaterial color={PALETTE.skin} roughness={0.7} />
              </mesh>

              {isMale ? (
                /* Matte Velvet Peci seated cleanly above forehead */
                <mesh
                  geometry={geos.peci}
                  position={[0, 0.028, -0.01]}
                  rotation={[-0.14, 0, 0]}
                  castShadow
                >
                  <meshStandardMaterial
                    color={PALETTE.peci}
                    roughness={0.92}
                    metalness={0.04}
                  />
                </mesh>
              ) : (
                /* Full 360-degree Mukenah Hood, Crown Cap & Chin Seal (only front face visible) */
                <group>
                  <mesh geometry={geos.mukenahHood} castShadow receiveShadow>
                    <meshStandardMaterial
                      color={PALETTE.mukenah}
                      roughness={0.82}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                  {/* Full Crown Forehead Band covering top of head 360° */}
                  <mesh position={[0, 0.072, 0]} rotation={[-0.12, 0, 0]} castShadow>
                    <sphereGeometry args={[RIG_DIMENSIONS.headRadius * 1.12, 24, 16, 0, Math.PI * 2, 0, 1.12]} />
                    <meshStandardMaterial
                      color={PALETTE.mukenah}
                      roughness={0.82}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                  <mesh geometry={geos.mukenahChin} castShadow>
                    <meshStandardMaterial
                      color={PALETTE.mukenah}
                      roughness={0.82}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                </group>
              )}
            </group>
          </group>

          {/* Left Arm (+X) */}
          <group
            ref={leftShoulderRef}
            position={[
              RIG_DIMENSIONS.shoulderHalfWidth,
              RIG_DIMENSIONS.shoulderYInTorso,
              0,
            ]}
          >
            <mesh geometry={geos.shoulderJoint} castShadow>
              <meshStandardMaterial
                color={isMale ? PALETTE.bajuKoko : PALETTE.mukenah}
                roughness={0.82}
              />
            </mesh>
            <mesh
              geometry={
                isMale ? geos.upperArmSleeveMale : geos.upperArmSleeveFemale
              }
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={isMale ? PALETTE.bajuKoko : PALETTE.mukenah}
                roughness={0.82}
              />
            </mesh>

            <group
              ref={leftElbowRef}
              position={[0, -RIG_DIMENSIONS.upperArmLength, 0]}
            >
              <mesh geometry={geos.elbowJoint} castShadow>
                <meshStandardMaterial
                  color={isMale ? PALETTE.bajuKoko : PALETTE.mukenah}
                  roughness={0.82}
                />
              </mesh>

              {isMale ? (
                <group>
                  <mesh
                    geometry={geos.forearmSleeveMale}
                    castShadow
                    receiveShadow
                  >
                    <meshStandardMaterial
                      color={PALETTE.bajuKoko}
                      roughness={0.82}
                    />
                  </mesh>
                  <mesh
                    position={[0, -RIG_DIMENSIONS.forearmLength * 0.72, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                  >
                    <torusGeometry args={[0.03, 0.0038, 8, 18]} />
                    <meshStandardMaterial
                      color={PALETTE.bajuTrim}
                      roughness={0.78}
                    />
                  </mesh>
                  <mesh geometry={geos.forearmSkin} castShadow receiveShadow>
                    <meshStandardMaterial
                      color={PALETTE.skin}
                      roughness={0.7}
                    />
                  </mesh>
                </group>
              ) : (
                <mesh
                  geometry={geos.forearmSleeveFemale}
                  castShadow
                  receiveShadow
                >
                  <meshStandardMaterial
                    color={PALETTE.mukenah}
                    roughness={0.84}
                  />
                </mesh>
              )}

              {/* Left Wrist & Hand */}
              <group
                ref={leftWristRef}
                position={[0, -RIG_DIMENSIONS.forearmLength, 0]}
              >
                <mesh geometry={geos.wristJoint} castShadow>
                  <meshStandardMaterial color={PALETTE.skin} roughness={0.7} />
                </mesh>
                <mesh geometry={geos.leftHand} castShadow receiveShadow>
                  <meshStandardMaterial color={PALETTE.skin} roughness={0.72} />
                </mesh>
                {/* Left Thumb on inner (-X) side */}
                <mesh
                  position={[-0.025, -0.036, -0.008]}
                  rotation={[0.25, 0, -0.45]}
                  castShadow
                >
                  <capsuleGeometry args={[0.0075, 0.028, 6, 8]} />
                  <meshStandardMaterial color={PALETTE.skin} roughness={0.72} />
                </mesh>
              </group>
            </group>
          </group>

          {/* Right Arm (-X) */}
          <group
            ref={rightShoulderRef}
            position={[
              -RIG_DIMENSIONS.shoulderHalfWidth,
              RIG_DIMENSIONS.shoulderYInTorso,
              0,
            ]}
          >
            <mesh geometry={geos.shoulderJoint} castShadow>
              <meshStandardMaterial
                color={isMale ? PALETTE.bajuKoko : PALETTE.mukenah}
                roughness={0.82}
              />
            </mesh>
            <mesh
              geometry={
                isMale ? geos.upperArmSleeveMale : geos.upperArmSleeveFemale
              }
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={isMale ? PALETTE.bajuKoko : PALETTE.mukenah}
                roughness={0.82}
              />
            </mesh>

            <group
              ref={rightElbowRef}
              position={[0, -RIG_DIMENSIONS.upperArmLength, 0]}
            >
              <mesh geometry={geos.elbowJoint} castShadow>
                <meshStandardMaterial
                  color={isMale ? PALETTE.bajuKoko : PALETTE.mukenah}
                  roughness={0.82}
                />
              </mesh>

              {isMale ? (
                <group>
                  <mesh
                    geometry={geos.forearmSleeveMale}
                    castShadow
                    receiveShadow
                  >
                    <meshStandardMaterial
                      color={PALETTE.bajuKoko}
                      roughness={0.82}
                    />
                  </mesh>
                  <mesh
                    position={[0, -RIG_DIMENSIONS.forearmLength * 0.72, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                  >
                    <torusGeometry args={[0.03, 0.0038, 8, 18]} />
                    <meshStandardMaterial
                      color={PALETTE.bajuTrim}
                      roughness={0.78}
                    />
                  </mesh>
                  <mesh geometry={geos.forearmSkin} castShadow receiveShadow>
                    <meshStandardMaterial
                      color={PALETTE.skin}
                      roughness={0.7}
                    />
                  </mesh>
                </group>
              ) : (
                <mesh
                  geometry={geos.forearmSleeveFemale}
                  castShadow
                  receiveShadow
                >
                  <meshStandardMaterial
                    color={PALETTE.mukenah}
                    roughness={0.84}
                  />
                </mesh>
              )}

              {/* Right Wrist, Palm & Articulated Index Finger (Tahiyat Isyarat) */}
              <group
                ref={rightWristRef}
                position={[0, -RIG_DIMENSIONS.forearmLength, 0]}
              >
                <mesh geometry={geos.wristJoint} castShadow>
                  <meshStandardMaterial color={PALETTE.skin} roughness={0.7} />
                </mesh>
                <mesh geometry={geos.rightPalm} castShadow receiveShadow>
                  <meshStandardMaterial color={PALETTE.skin} roughness={0.72} />
                </mesh>
                {/* Right Thumb on inner (+X) side */}
                <mesh
                  position={[0.025, -0.036, -0.008]}
                  rotation={[0.25, 0, 0.45]}
                  castShadow
                >
                  <capsuleGeometry args={[0.0075, 0.028, 6, 8]} />
                  <meshStandardMaterial color={PALETTE.skin} roughness={0.72} />
                </mesh>

                {/* Articulated Right Index Finger (Stage 9 Tahiyat Isyarat) */}
                <group
                  ref={rightIndexFingerRef}
                  position={[0.017, -RIG_DIMENSIONS.handLength * 0.5, 0]}
                >
                  <mesh geometry={geos.finger} castShadow>
                    <meshStandardMaterial
                      color={PALETTE.skin}
                      roughness={0.72}
                    />
                  </mesh>
                </group>

                {/* Middle, Ring, Pinky Fingers Group */}
                <group
                  ref={rightOtherFingersRef}
                  position={[-0.009, -RIG_DIMENSIONS.handLength * 0.5, 0]}
                >
                  <mesh
                    geometry={geos.finger}
                    position={[0.01, 0, 0]}
                    castShadow
                  >
                    <meshStandardMaterial
                      color={PALETTE.skin}
                      roughness={0.72}
                    />
                  </mesh>
                  <mesh
                    geometry={geos.finger}
                    position={[-0.003, 0.002, 0]}
                    scale={[0.94, 0.94, 0.94]}
                    castShadow
                  >
                    <meshStandardMaterial
                      color={PALETTE.skin}
                      roughness={0.72}
                    />
                  </mesh>
                  <mesh
                    geometry={geos.finger}
                    position={[-0.015, 0.006, 0]}
                    scale={[0.85, 0.82, 0.85]}
                    castShadow
                  >
                    <meshStandardMaterial
                      color={PALETTE.skin}
                      roughness={0.72}
                    />
                  </mesh>
                </group>
              </group>
            </group>
          </group>
        </group>

        {/* Left Leg (+X) — hidden under unified Gamis skirt when standing in female mode */}
        <group
          ref={leftHipRef}
          position={[RIG_DIMENSIONS.hipHalfWidth, 0, 0]}
          visible={isMale || !isStandingStraight}
        >
          <mesh geometry={geos.hipJoint} castShadow>
            <meshStandardMaterial
              color={isMale ? PALETTE.sarung : PALETTE.mukenah}
              roughness={0.85}
            />
          </mesh>
          <mesh
            geometry={
              isMale
                ? geos.sarungUpper
                : geos.mukenahSkirtUpper
            }
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color={isMale ? PALETTE.sarung : PALETTE.mukenah}
              roughness={0.85}
            />
          </mesh>
          {isMale && (
            /* Subtle Woven Gold Band near Sarung Hem */
            <mesh
              position={[0, -RIG_DIMENSIONS.kneeToHip * 0.86, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <torusGeometry args={[0.088, 0.004, 8, 22]} />
              <meshStandardMaterial
                color={PALETTE.sarungAccent}
                roughness={0.7}
              />
            </mesh>
          )}

          <group
            ref={leftKneeRef}
            position={[0, -RIG_DIMENSIONS.kneeToHip, 0]}
          >
            {isMale && (
              <mesh geometry={geos.kneeJoint} castShadow>
                <meshStandardMaterial color={PALETTE.trousers} roughness={0.86} />
              </mesh>
            )}
            <mesh
              geometry={isMale ? geos.shinMale : geos.mukenahSkirtLower}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={isMale ? PALETTE.trousers : PALETTE.mukenah}
                roughness={0.86}
              />
            </mesh>
            {!isMale && (
              <mesh
                position={[0, -RIG_DIMENSIONS.ankleToKnee * 0.9, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <torusGeometry args={[0.072, 0.0035, 8, 22]} />
                <meshStandardMaterial
                  color={PALETTE.mukenahGold}
                  roughness={0.72}
                />
              </mesh>
            )}

            <group
              ref={leftAnkleRef}
              position={[0, -RIG_DIMENSIONS.ankleToKnee, 0]}
            >
              <mesh geometry={geos.ankleJoint} castShadow>
                <meshStandardMaterial
                  color={isMale ? PALETTE.skin : PALETTE.mukenah}
                  roughness={0.8}
                />
              </mesh>
              <mesh geometry={geos.foot} castShadow receiveShadow>
                <meshStandardMaterial
                  color={isMale ? PALETTE.skin : PALETTE.mukenah}
                  roughness={0.82}
                />
              </mesh>
            </group>
          </group>
        </group>

        {/* Right Leg (-X) — hidden under unified Gamis skirt when standing in female mode */}
        <group
          ref={rightHipRef}
          position={[-RIG_DIMENSIONS.hipHalfWidth, 0, 0]}
          visible={isMale || !isStandingStraight}
        >
          <mesh geometry={geos.hipJoint} castShadow>
            <meshStandardMaterial
              color={isMale ? PALETTE.sarung : PALETTE.mukenah}
              roughness={0.85}
            />
          </mesh>
          <mesh
            geometry={
              isMale
                ? geos.sarungUpper
                : geos.mukenahSkirtUpper
            }
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color={isMale ? PALETTE.sarung : PALETTE.mukenah}
              roughness={0.85}
            />
          </mesh>
          {isMale && (
            <mesh
              position={[0, -RIG_DIMENSIONS.kneeToHip * 0.86, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <torusGeometry args={[0.088, 0.004, 8, 22]} />
              <meshStandardMaterial
                color={PALETTE.sarungAccent}
                roughness={0.7}
              />
            </mesh>
          )}

          <group
            ref={rightKneeRef}
            position={[0, -RIG_DIMENSIONS.kneeToHip, 0]}
          >
            {isMale && (
              <mesh geometry={geos.kneeJoint} castShadow>
                <meshStandardMaterial color={PALETTE.trousers} roughness={0.86} />
              </mesh>
            )}
            <mesh
              geometry={isMale ? geos.shinMale : geos.mukenahSkirtLower}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial
                color={isMale ? PALETTE.trousers : PALETTE.mukenah}
                roughness={0.86}
              />
            </mesh>
            {!isMale && (
              <mesh
                position={[0, -RIG_DIMENSIONS.ankleToKnee * 0.9, 0]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <torusGeometry args={[0.072, 0.0035, 8, 22]} />
                <meshStandardMaterial
                  color={PALETTE.mukenahGold}
                  roughness={0.72}
                />
              </mesh>
            )}

            <group
              ref={rightAnkleRef}
              position={[0, -RIG_DIMENSIONS.ankleToKnee, 0]}
            >
              <mesh geometry={geos.ankleJoint} castShadow>
                <meshStandardMaterial
                  color={isMale ? PALETTE.skin : PALETTE.mukenah}
                  roughness={0.8}
                />
              </mesh>
              <mesh geometry={geos.foot} castShadow receiveShadow>
                <meshStandardMaterial
                  color={isMale ? PALETTE.skin : PALETTE.mukenah}
                  roughness={0.82}
                />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
