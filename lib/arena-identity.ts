export const arenaAvatars = [
 {emoji:'🦊',label:'Fox'}, {emoji:'🐼',label:'Panda'}, {emoji:'🦁',label:'Lion'},
 {emoji:'🐸',label:'Frog'}, {emoji:'🦉',label:'Owl'}, {emoji:'🐙',label:'Octopus'},
 {emoji:'🚀',label:'Rocket'}, {emoji:'🌟',label:'Star'}, {emoji:'🦄',label:'Unicorn'},
 {emoji:'🐲',label:'Dragon'}, {emoji:'🐧',label:'Penguin'}, {emoji:'🐝',label:'Bee'},
] as const;

const adjectives = ['Bright','Clever','Cosmic','Daring','Happy','Lucky','Mighty','Sunny','Swift','Wonder'];
const nouns = ['Badger','Comet','Fox','Owl','Panda','Penguin','Rocket','Spark','Tiger','Wizard'];
export function suggestedArenaName(){
 return adjectives[Math.floor(Math.random()*adjectives.length)]+' '+nouns[Math.floor(Math.random()*nouns.length)];
}
