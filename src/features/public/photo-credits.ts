// Credits for the stand-in equipment photos taken from Wikimedia Commons (11 Dec 2026), keyed by their path in the
// equipment-images bucket. CC BY / BY-SA photos must show the author and licence wherever they appear. A photo the
// owner uploads later gets a new path, so its credit simply stops showing.

export type PhotoCredit = { by: string; license: string; page: string }

export const PHOTO_CREDITS: Record<string, PhotoCredit> = {
  'stock/dumbbells.jpg': { by: "Ser Amantio di Nicolao", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Colorful_pile_of_dumbbells_at_the_gym.jpg" },
  'stock/cable.jpg': { by: "KeepActive Australia from Melbourne, VIC, Australia", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Functional_Trainer_Exercise_Machine_at_Gym.jpg" },
  'stock/calf.jpg': { by: "George Stepanek", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:SeatedCalfRaiseMachineExercise.JPG" },
  'stock/pecdeck.jpg': { by: "Aliva Sahoo", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Pec_deck_Fly.jpg" },
  'stock/elliptical.jpg': { by: "Cpetro45", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Elliptical_machine.jpg" },
  'stock/bike.jpg': { by: "Antony McCallum", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Spinning-bike.jpg" },
  'stock/bench.jpg': { by: "Wolfgang1018", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Two_weight_training_benches.jpg" },
  'stock/hip.jpg': { by: "Teemeah", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Hip_abductor_machine.jpg" },
  'stock/latpull.jpg': { by: "Santeri Viinamäki", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Lat_pulldown_machine_20180112.jpg" },
  'stock/legpress.jpg': { by: "Paulmcdonald", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Leg_Press_Machine.jpg" },
  'stock/barbell.jpg': { by: "Tomáš Pilík", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Olympic_barbell.jpg" },
  'stock/rower.jpg': { by: "", license: "Public domain", page: "https://commons.wikimedia.org/wiki/File:Concept_2_Indoor_Rowers.JPG" },
  'stock/smith.jpg': { by: "Wikideas1", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:Smith_machine.webp" },
  'stock/treadmill.jpg': { by: "GhoziSeptiandri", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Treadmill-gym.jpg" },
}

/** "Photo: name, CC BY-SA 4.0" for a credited stock photo, or null. */
export function photoCredit(path: string | null | undefined) {
  const c = path ? PHOTO_CREDITS[path] : undefined
  return c ? { ...c, text: `Photo: ${[c.by, c.license].filter(Boolean).join(', ')}` } : null
}
