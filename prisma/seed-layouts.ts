// Demo carpark layouts loaded by the seed. Kept apart from seed.ts so tests can check them.
// E entry gate, X exit gate, = road, > < ^ v one-way, # obstacle, S slot, B buffer, U unavailable,
// M mall entrance, L lift, / escalator (walk-in access for people, shown on the map only).

export type SeedCarpark = { name: string; hourlyRate: string; prefix: string; rows: string[] };

export const SEED_CARPARKS: SeedCarpark[] = [
  {
    name: "Main Carpark",
    hourlyRate: "3.00",
    prefix: "A",
    rows: [
      "####M######LL/##",
      "#SSSSSSSSSSSSSS#",
      "E==============#",
      "#SSSSSSBB#SSSS=#",
      "##############=#",
      "#SSSSSSSSSSSSU=#",
      "X<<<<<<<<<<<<<<#",
      "################",
    ],
  },
  {
    // Entry on the west wall, exit on the south wall, one clockwise one-way loop.
    name: "North Carpark",
    hourlyRate: "2.50",
    prefix: "B",
    rows: [
      "##################",
      "#SSSSSSSSSSSSSSSS#",
      "E>>>>>>>>>>>>>>>v#",
      "#^SSSSS##SSSBBSUv#",
      "#^SSSSS##SSSSSSSv#",
      "#=<<<<<<<<<<<<<<<#",
      "#=SSSSS##SSSSSSS##",
      "#X#####M####LL/###",
    ],
  },
];
