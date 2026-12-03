// ============================================================
//  ghostdata.js — evidence types and the ghost field guide.
//  Every ghost has exactly 3 evidences; every combination is unique.
// ============================================================
import { gtColor } from './monke.js';
import * as THREE from 'three';

export const EVIDENCE = [
  { id:'emf',      name:'EMF LEVEL 5',        how:'EMF reader spikes to 5 where the ghost touches things.' },
  { id:'spirit',   name:'SPIRIT BOX',         how:'Ask questions with the spirit box in its area. It answers.' },
  { id:'uv',       name:'UV HANDPRINTS',      how:'Monke handprints glow under the UV light where it has been.' },
  { id:'orbs',     name:'GHOST ORBS',         how:'Floating orbs, only visible through the video camera.' },
  { id:'freezing', name:'FREEZING TEMPS',     how:'The thermometer drops below 0°C in its area.' },
  { id:'leader',   name:'LEADERBOARD GLITCH', how:'A garbled name appears on the leaderboard in the stump.' },
  { id:'siren',    name:'SIREN BROADCAST',    how:'The siren plays something on its own. Its lamp blinks.' },
];
export const EV = Object.fromEntries(EVIDENCE.map(e => [e.id, e]));

export const GHOST_TYPES = {
  daisy: {
    name:'DAISY09', color:gtColor(9,6,9), longArms:true, ui:'#ff9ee8',
    evidence:['siren', 'emf', 'orbs'], huntSanity:55,
    lore:'Used to be called HAPPYMONKE. Pink, with long arms, and she shifts color when she walks. She moves stiffly, one frame at a time.',
    tell:'Sings "Daisy Bell" in an old computer voice. During hunts she glitches closer when you are far away.',
  },
  pbbv: {
    name:'PBBV', color:new THREE.Color(0xe98a74), face:'red', ui:'#ff8a70',
    evidence:['leader', 'spirit', 'freezing'], huntSanity:50,
    lore:'The first ghost. Salmon fur, red eyes, hands held in a triangle. Likes to pace back and forth.',
    tell:'While hunting he is slow if you LOOK at him and very fast if you don\'t. His leaderboard glitch erases every other name.',
  },
  j3vu: {
    name:'J3VU', color:gtColor(0,9,0), longArms:true, ui:'#4dff4d',
    evidence:['spirit', 'siren', 'uv'], huntSanity:50,
    lore:'Neon green, color code 0 9 0. Walks so perfectly people call him a bot. "I am not PBBV. I am J3VU."',
    tell:'Blinks (teleports) toward you instead of walking. Plays the rabbit song, slowed down and warped.',
  },
  banshee: {
    name:'BANSHEE', color:new THREE.Color(0xf1f1f1), face:'blank', ui:'#ffffff',
    evidence:['uv', 'orbs', 'freezing'], huntSanity:50,
    lore:'A white monke with no face. Usually seen around the treehouse. She doesn\'t like eye contact.',
    tell:'If you look at her she lets out an ear-piercing scream that keeps getting louder. She whispers your name.',
  },
  warning: {
    name:'WARNING BOT', color:new THREE.Color(0xff8a1a), ui:'#ffb347',
    evidence:['emf', 'leader', 'siren'], huntSanity:45,
    lore:'Claims to be an official bot from Lemming. Joins lobbies to "warn" players about a virus. Often just stands there.',
    tell:'Its hunts begin with an Emergency Alert broadcast instead of the siren. It always knows where you are, but it\'s slow.',
  },
  tiptoe: {
    name:'TIPTOE', color:new THREE.Color(0x5b4a6e), longArms:true, tall:true, ui:'#b49cff',
    evidence:['uv', 'emf', 'freezing'], huntSanity:55,
    lore:'Too tall, arms too long. Hums a soft, tiptoeing tune. Known for crashing games.',
    tell:'Its hunts are almost silent. You only hear a faint tune when it\'s close, and then it speeds up.',
  },
  statue: {
    name:'STATUE', color:new THREE.Color(0x9a9a9a), face:'stone', ui:'#cfcfcf',
    evidence:['orbs', 'leader', 'uv'], huntSanity:45,
    lore:'Grey as stone. Nobody has ever seen it move.',
    tell:'It can\'t move while you\'re looking at it. Look away and it lurches closer with a grinding sound.',
  },
  echo: {
    name:'ECHO', color:new THREE.Color(0x1fe3ee), ui:'#4ff3ff',
    evidence:['spirit', 'orbs', 'freezing'], huntSanity:50,
    lore:'Cyan, with a little music box that plays the rabbit song. Shows up in mirrors, standing behind you.',
    tell:'Repeats your own questions back through the spirit box. Its hunts copy other ghosts, but the music box gives it away.',
  },
  run: {
    name:'RUN', color:new THREE.Color(0x161616), longArms:true, ui:'#9a9a9a',
    evidence:['emf', 'spirit', 'uv'], huntSanity:50,
    lore:'A black monke with long arms. Plays the rabbit song at full speed. Exactly what the name says.',
    tell:'Slow when it can\'t see you, terrifyingly fast once it can. Break line of sight!',
  },
};

export const GHOST_IDS = Object.keys(GHOST_TYPES);

export const DIFFICULTY = {
  amateur:      { name:'AMATEUR',      awareMin:13, sanityDrain:0.16, huntBonus:-8, lives:3 },
  intermediate: { name:'INTERMEDIATE', awareMin:10, sanityDrain:0.22, huntBonus:0,  lives:3 },
  professional: { name:'PROFESSIONAL', awareMin:7,  sanityDrain:0.30, huntBonus:8,  lives:2 },
};
