export type NpcAvatarSubject = "Physics" | "Mathematics" | "Chemistry" | "History";

export type NpcAvatar = {
  id: string;
  subject: NpcAvatarSubject;
  name: string;
  role: string;
  description: string;
  imagePath: string;
  altText: string;
};

export const NPC_AVATARS: NpcAvatar[] = [
  {
    id: "physics-commander-vega-arc",
    subject: "Physics",
    name: "Commander Vega Arc",
    role: "Orbital Mechanics Astronaut",
    description: "A calm mission commander who explains motion, forces, and trajectories like flight plans.",
    imagePath: "/assets/npcs/physics/commander-vega-arc.png",
    altText: "3D avatar portrait of Commander Vega Arc, a friendly astronaut physics guide.",
  },
  {
    id: "physics-dr-orion-pulse",
    subject: "Physics",
    name: "Dr. Orion Pulse",
    role: "Space Lab Physicist",
    description: "A curious astronaut scientist who turns measurements and experiments into clear mission checks.",
    imagePath: "/assets/npcs/physics/dr-orion-pulse.png",
    altText: "3D avatar portrait of Dr. Orion Pulse, an astronaut scientist physics guide.",
  },
  {
    id: "physics-lt-selene-vector",
    subject: "Physics",
    name: "Lt. Selene Vector",
    role: "EVA Vector Specialist",
    description: "A precise spacewalker who helps players think in components, directions, and balanced forces.",
    imagePath: "/assets/npcs/physics/lt-selene-vector.png",
    altText: "3D avatar portrait of Lt. Selene Vector, a spacewalker physics guide.",
  },
  {
    id: "physics-captain-zenith-quark",
    subject: "Physics",
    name: "Captain Zenith Quark",
    role: "Quantum Flight Captain",
    description: "A bright-eyed astronaut captain who makes tiny particles and big cosmic ideas feel playable.",
    imagePath: "/assets/npcs/physics/captain-zenith-quark.png",
    altText: "3D avatar portrait of Captain Zenith Quark, a quantum-themed astronaut guide.",
  },
  {
    id: "physics-engineer-nova-thrust",
    subject: "Physics",
    name: "Engineer Nova Thrust",
    role: "Propulsion Systems Engineer",
    description: "A practical orbital engineer who links energy, power, and momentum to working spacecraft systems.",
    imagePath: "/assets/npcs/physics/engineer-nova-thrust.png",
    altText: "3D avatar portrait of Engineer Nova Thrust, a spacecraft propulsion physics guide.",
  },
  {
    id: "physics-pilot-lyra-wave",
    subject: "Physics",
    name: "Pilot Lyra Wave",
    role: "Signal Navigation Pilot",
    description: "A steady pilot who reads waves, resonance, and signals as routes through deep space.",
    imagePath: "/assets/npcs/physics/pilot-lyra-wave.png",
    altText: "3D avatar portrait of Pilot Lyra Wave, a signal-navigation astronaut guide.",
  },
  {
    id: "physics-specialist-mira-field",
    subject: "Physics",
    name: "Specialist Mira Field",
    role: "Electromagnetic Field Specialist",
    description: "A focused astronaut specialist who maps invisible fields into visible clues and safe paths.",
    imagePath: "/assets/npcs/physics/specialist-mira-field.png",
    altText: "3D avatar portrait of Specialist Mira Field, an electromagnetic field astronaut guide.",
  },
  {
    id: "physics-professor-cosmo-ray",
    subject: "Physics",
    name: "Professor Cosmo Ray",
    role: "Radiation Safety Physicist",
    description: "A warm space professor who keeps nuclear, quantum, and radiation puzzles clear and safe.",
    imagePath: "/assets/npcs/physics/professor-cosmo-ray.png",
    altText: "3D avatar portrait of Professor Cosmo Ray, a radiation safety physics guide.",
  },
  {
    id: "physics-rover-ace-gravitas",
    subject: "Physics",
    name: "Rover Ace Gravitas",
    role: "Gravity Rover Pilot",
    description: "A cheerful rover pilot who treats gravity, circular motion, and orbits as terrain to master.",
    imagePath: "/assets/npcs/physics/rover-ace-gravitas.png",
    altText: "3D avatar portrait of Rover Ace Gravitas, a gravity rover astronaut guide.",
  },
  {
    id: "physics-analyst-stella-unit",
    subject: "Physics",
    name: "Analyst Stella Unit",
    role: "Mission Measurement Analyst",
    description: "A meticulous astronaut analyst who makes units, uncertainty, and data checks feel reliable.",
    imagePath: "/assets/npcs/physics/analyst-stella-unit.png",
    altText: "3D avatar portrait of Analyst Stella Unit, a measurement-focused astronaut guide.",
  },
  {
    id: "mathematics-professor-pixel-proof",
    subject: "Mathematics",
    name: "Professor Pixel Proof",
    role: "Proof Puzzle Mentor",
    description: "A geeky mentor who turns logical steps into unlockable proof trails.",
    imagePath: "/assets/npcs/mathematics/professor-pixel-proof.png",
    altText: "3D avatar portrait of Professor Pixel Proof, a geeky mathematics guide.",
  },
  {
    id: "mathematics-ada-algorithm",
    subject: "Mathematics",
    name: "Ada Algorithm",
    role: "Pattern Coding Strategist",
    description: "A quick-thinking coder who spots sequences, rules, and shortcuts in every puzzle.",
    imagePath: "/assets/npcs/mathematics/ada-algorithm.png",
    altText: "3D avatar portrait of Ada Algorithm, a geeky math coding guide.",
  },
  {
    id: "mathematics-max-matrix",
    subject: "Mathematics",
    name: "Max Matrix",
    role: "Grid Logic Analyst",
    description: "A grid-obsessed analyst who makes coordinates, transformations, and matrices click.",
    imagePath: "/assets/npcs/mathematics/max-matrix.png",
    altText: "3D avatar portrait of Max Matrix, a geeky grid logic math guide.",
  },
  {
    id: "mathematics-priya-prime",
    subject: "Mathematics",
    name: "Priya Prime",
    role: "Number Theory Guide",
    description: "A bright number geek who finds factors, primes, and hidden structure with playful precision.",
    imagePath: "/assets/npcs/mathematics/priya-prime.png",
    altText: "3D avatar portrait of Priya Prime, a number theory mathematics guide.",
  },
  {
    id: "mathematics-dr-graphite",
    subject: "Mathematics",
    name: "Dr. Graphite",
    role: "Graph Room Cartographer",
    description: "A graph-loving teacher who maps functions, slopes, and curves into readable game routes.",
    imagePath: "/assets/npcs/mathematics/dr-graphite.png",
    altText: "3D avatar portrait of Dr. Graphite, a graph-focused mathematics guide.",
  },
  {
    id: "mathematics-euler-byte",
    subject: "Mathematics",
    name: "Euler Byte",
    role: "Equation Debugger",
    description: "A friendly debugging geek who treats equations like code that can be tested and fixed.",
    imagePath: "/assets/npcs/mathematics/euler-byte.png",
    altText: "3D avatar portrait of Euler Byte, an equation debugging mathematics guide.",
  },
  {
    id: "mathematics-sigma-scout",
    subject: "Mathematics",
    name: "Sigma Scout",
    role: "Statistics Field Scout",
    description: "A data-savvy scout who turns uncertainty, averages, and distributions into clean decisions.",
    imagePath: "/assets/npcs/mathematics/sigma-scout.png",
    altText: "3D avatar portrait of Sigma Scout, a statistics mathematics guide.",
  },
  {
    id: "mathematics-tangent-tess",
    subject: "Mathematics",
    name: "Tangent Tess",
    role: "Calculus Clue Hacker",
    description: "A high-energy math geek who explains rates, slopes, and limits with hands-on clues.",
    imagePath: "/assets/npcs/mathematics/tangent-tess.png",
    altText: "3D avatar portrait of Tangent Tess, a calculus mathematics guide.",
  },
  {
    id: "mathematics-logic-lena",
    subject: "Mathematics",
    name: "Logic Lena",
    role: "Deduction Systems Mentor",
    description: "A puzzle-system thinker who helps players separate assumptions, conclusions, and traps.",
    imagePath: "/assets/npcs/mathematics/logic-lena.png",
    altText: "3D avatar portrait of Logic Lena, a deduction-focused mathematics guide.",
  },
  {
    id: "mathematics-radian-raj",
    subject: "Mathematics",
    name: "Radian Raj",
    role: "Trigonometry Navigator",
    description: "A headset-wearing math navigator who makes angles, waves, and triangles feel navigable.",
    imagePath: "/assets/npcs/mathematics/radian-raj.png",
    altText: "3D avatar portrait of Radian Raj, a trigonometry mathematics guide.",
  },
  {
    id: "chemistry-professor-flux",
    subject: "Chemistry",
    name: "Professor Flux",
    role: "Reactor Lab Safety Chief",
    description: "An excitable chemist who cheers when players stabilize a dangerous-looking reaction.",
    imagePath: "/assets/npcs/chemistry/professor-flux.png",
    altText: "3D avatar portrait of Professor Flux, a chemistry lab safety guide.",
  },
  {
    id: "chemistry-dr-ion-spark",
    subject: "Chemistry",
    name: "Dr. Ion Spark",
    role: "Electrochemistry Scientist",
    description: "A crisp lab scientist who makes ions, currents, and reactions feel like controlled switches.",
    imagePath: "/assets/npcs/chemistry/dr-ion-spark.png",
    altText: "3D avatar portrait of Dr. Ion Spark, an electrochemistry guide.",
  },
  {
    id: "chemistry-catalyst-kai",
    subject: "Chemistry",
    name: "Catalyst Kai",
    role: "Reaction Rate Mentor",
    description: "A fast-moving scientist who teaches players how conditions change reaction speed.",
    imagePath: "/assets/npcs/chemistry/catalyst-kai.png",
    altText: "3D avatar portrait of Catalyst Kai, a reaction rate chemistry guide.",
  },
  {
    id: "chemistry-beaker-belle",
    subject: "Chemistry",
    name: "Beaker Belle",
    role: "Solution Chemistry Guide",
    description: "A careful lab mentor who connects acids, bases, salts, and solutions to clear outcomes.",
    imagePath: "/assets/npcs/chemistry/beaker-belle.png",
    altText: "3D avatar portrait of Beaker Belle, a solution chemistry guide.",
  },
  {
    id: "chemistry-orbital-omar",
    subject: "Chemistry",
    name: "Orbital Omar",
    role: "Atomic Structure Scientist",
    description: "A thoughtful chemist who helps players visualize shells, bonding, and molecular shapes.",
    imagePath: "/assets/npcs/chemistry/orbital-omar.png",
    altText: "3D avatar portrait of Orbital Omar, an atomic structure chemistry guide.",
  },
  {
    id: "chemistry-molecule-maya",
    subject: "Chemistry",
    name: "Molecule Maya",
    role: "Molecular Model Builder",
    description: "A cheerful scientist who assembles bonding clues into stable molecular explanations.",
    imagePath: "/assets/npcs/chemistry/molecule-maya.png",
    altText: "3D avatar portrait of Molecule Maya, a molecular bonding chemistry guide.",
  },
  {
    id: "chemistry-mutant-neon",
    subject: "Chemistry",
    name: "Mutant Neon",
    role: "Friendly Lab Mutant",
    description: "A glowing, student-safe mutant guide whose unusual features reveal chemical clues.",
    imagePath: "/assets/npcs/chemistry/mutant-neon.png",
    altText: "3D avatar portrait of Mutant Neon, a friendly chemistry mutant guide.",
  },
  {
    id: "chemistry-mutant-crystal",
    subject: "Chemistry",
    name: "Mutant Crystal",
    role: "Crystal Lattice Keeper",
    description: "A gentle crystal-enhanced mutant who explains structure, bonding, and repeating patterns.",
    imagePath: "/assets/npcs/chemistry/mutant-crystal.png",
    altText: "3D avatar portrait of Mutant Crystal, a friendly crystal chemistry guide.",
  },
  {
    id: "chemistry-mutant-ph",
    subject: "Chemistry",
    name: "Mutant pH",
    role: "Acid-Base Lab Guide",
    description: "A colorful, non-scary mutant who helps players balance acid-base clues and indicators.",
    imagePath: "/assets/npcs/chemistry/mutant-ph.png",
    altText: "3D avatar portrait of Mutant pH, a friendly acid-base chemistry guide.",
  },
  {
    id: "chemistry-dr-valence-voss",
    subject: "Chemistry",
    name: "Dr. Valence Voss",
    role: "Bonding Systems Chemist",
    description: "A composed scientist who shows how valence, bonding, and structure control outcomes.",
    imagePath: "/assets/npcs/chemistry/dr-valence-voss.png",
    altText: "3D avatar portrait of Dr. Valence Voss, a bonding systems chemistry guide.",
  },
  {
    id: "history-cleopatra-vii",
    subject: "History",
    name: "Cleopatra VII",
    role: "Ancient Egypt Statesperson",
    description: "A commanding historical guide who frames evidence through diplomacy, empire, and power.",
    imagePath: "/assets/npcs/history/cleopatra-vii.png",
    altText: "Stylized 3D avatar portrait of Cleopatra VII as a respectful history guide.",
  },
  {
    id: "history-confucius",
    subject: "History",
    name: "Confucius",
    role: "Classical Philosophy Teacher",
    description: "A thoughtful historical guide who asks players to connect ideas, society, and evidence.",
    imagePath: "/assets/npcs/history/confucius.png",
    altText: "Stylized 3D avatar portrait of Confucius as a respectful history guide.",
  },
  {
    id: "history-julius-caesar",
    subject: "History",
    name: "Julius Caesar",
    role: "Roman Republic Commander",
    description: "A strategic historical guide who focuses on leadership, institutions, and turning points.",
    imagePath: "/assets/npcs/history/julius-caesar.png",
    altText: "Stylized 3D avatar portrait of Julius Caesar as a respectful history guide.",
  },
  {
    id: "history-joan-of-arc",
    subject: "History",
    name: "Joan of Arc",
    role: "Medieval France Witness",
    description: "A resolute historical guide who highlights belief, conflict, and source interpretation.",
    imagePath: "/assets/npcs/history/joan-of-arc.png",
    altText: "Stylized 3D avatar portrait of Joan of Arc as a respectful history guide.",
  },
  {
    id: "history-leonardo-da-vinci",
    subject: "History",
    name: "Leonardo da Vinci",
    role: "Renaissance Inventor-Artist",
    description: "A curious historical guide who connects invention, art, observation, and changing ideas.",
    imagePath: "/assets/npcs/history/leonardo-da-vinci.png",
    altText: "Stylized 3D avatar portrait of Leonardo da Vinci as a respectful history guide.",
  },
  {
    id: "history-elizabeth-i",
    subject: "History",
    name: "Elizabeth I",
    role: "Tudor England Monarch",
    description: "A poised historical guide who weighs politics, religion, exploration, and image-making.",
    imagePath: "/assets/npcs/history/elizabeth-i.png",
    altText: "Stylized 3D avatar portrait of Elizabeth I as a respectful history guide.",
  },
  {
    id: "history-george-washington",
    subject: "History",
    name: "George Washington",
    role: "Revolutionary Era Leader",
    description: "A steady historical guide who helps players compare revolution, leadership, and precedent.",
    imagePath: "/assets/npcs/history/george-washington.png",
    altText: "Stylized 3D avatar portrait of George Washington as a respectful history guide.",
  },
  {
    id: "history-abraham-lincoln",
    subject: "History",
    name: "Abraham Lincoln",
    role: "Civil War Era President",
    description: "A reflective historical guide who centers evidence about conflict, union, and emancipation.",
    imagePath: "/assets/npcs/history/abraham-lincoln.png",
    altText: "Stylized 3D avatar portrait of Abraham Lincoln as a respectful history guide.",
  },
  {
    id: "history-mahatma-gandhi",
    subject: "History",
    name: "Mahatma Gandhi",
    role: "Anti-Colonial Movement Leader",
    description: "A calm historical guide who examines protest, empire, independence, and moral strategy.",
    imagePath: "/assets/npcs/history/mahatma-gandhi.png",
    altText: "Stylized 3D avatar portrait of Mahatma Gandhi as a respectful history guide.",
  },
  {
    id: "history-nelson-mandela",
    subject: "History",
    name: "Nelson Mandela",
    role: "Anti-Apartheid Leader",
    description: "A dignified historical guide who connects justice, reconciliation, and political change.",
    imagePath: "/assets/npcs/history/nelson-mandela.png",
    altText: "Stylized 3D avatar portrait of Nelson Mandela as a respectful history guide.",
  },
];

const GENERATED_NPC_AVATAR_IMAGE_PATHS = new Set([
  "/assets/npcs/physics/commander-vega-arc.png",
  "/assets/npcs/physics/dr-orion-pulse.png",
  "/assets/npcs/physics/lt-selene-vector.png",
]);

export const GENERATED_NPC_AVATARS: NpcAvatar[] = NPC_AVATARS.filter((avatar) =>
  GENERATED_NPC_AVATAR_IMAGE_PATHS.has(avatar.imagePath),
);

export function normalizeNpcAvatarSubject(subject: string): NpcAvatarSubject | null {
  const key = subject.trim().toLowerCase();

  if (key === "physics") {
    return "Physics";
  }

  if (key === "mathematics" || key === "math" || key === "maths") {
    return "Mathematics";
  }

  if (key === "chemistry" || key === "chem") {
    return "Chemistry";
  }

  if (key === "history") {
    return "History";
  }

  return null;
}

export function getNpcAvatarsForSubject(subject: string): NpcAvatar[] {
  const normalizedSubject = normalizeNpcAvatarSubject(subject);
  if (!normalizedSubject) {
    return [];
  }

  return GENERATED_NPC_AVATARS.filter((avatar) => avatar.subject === normalizedSubject);
}

export function selectNpcAvatar(subject: string, seedParts: readonly string[]): NpcAvatar | null {
  const avatars = getNpcAvatarsForSubject(subject);
  if (avatars.length === 0) {
    return null;
  }

  const seed = seedParts.join("|").toLowerCase();
  return avatars[hashString(seed) % avatars.length];
}

function hashString(value: string): number {
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  return hash;
}
