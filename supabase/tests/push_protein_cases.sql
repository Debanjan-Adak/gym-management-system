-- height cm, weight kg, goals, age, protein target in grams. The one list both sides are checked against:
-- vitest runs computeTarget over these rows, push-test.sql runs private.protein_target_for. Must return no rows.
select * from (values
  (170, 70, '{}'::text[], 30, 126),
  (170, 70, '{FAT_LOSS}'::text[], 30, 140),
  (170, 70, '{FAT_LOSS,MUSCLE_GAIN}'::text[], 30, 126),
  (170, 95, '{FAT_LOSS}'::text[], 41, 156),
  (182, 110.5, '{MUSCLE_GAIN}'::text[], 25, 162),
  (160, 45, '{FAT_LOSS}'::text[], 28, 81),
  (155, 50, '{FAT_LOSS}'::text[], 17, 90),
  (155, 50, '{WEIGHT_GAIN}'::text[], 17, 90),
  (175.5, 76.9, '{STRENGTH,GENERAL}'::text[], 52, 138),
  (165, 68.0625, '{}'::text[], 22, 123),
  (150, 39, '{ENDURANCE}'::text[], 66, 70)
) as c(height, weight, goals, age, expected)
where private.protein_target_for(height, weight, goals, age) is distinct from expected;
