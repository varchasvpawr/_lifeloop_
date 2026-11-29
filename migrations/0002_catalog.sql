INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'Desk buddy organiser','Organise','["plastic bottle","paper","tape","marker"]'::jsonb,30,'Beginner',20,'Turn a clean plastic bottle into a tidy home for pencils and brushes.','["Wash and dry one bottle.","Mark a wide opening.","Ask an adult to cut along the line.","Cover the edge and decorate.","Use it to organise pencils."]'::jsonb,'Adult help for cutting. Cover sharp edges with tape.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='Desk buddy organiser');
INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'Self-watering planter','Grow','["plastic bottle","soil","small plant","string"]'::jsonb,25,'Beginner',25,'Make a simple planter from a clean bottle for a small herb or cutting.','["Wash and dry the bottle.","Ask an adult to cut it in half.","Add water to the lower part.","Set the upper part upside down with soil.","Add a small plant and watch it grow."]'::jsonb,'Use only a clean food-grade bottle. Adult help for cutting.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='Self-watering planter');
INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'Bottle-cap mosaic','Create','["bottle caps","cardboard","glue"]'::jsonb,15,'Beginner',35,'Arrange clean caps into a colourful pattern on a sturdy card base.','["Rinse and dry the caps.","Draw a simple pattern.","Arrange caps before gluing.","Ask an adult to supervise glue.","Let the picture dry flat."]'::jsonb,'Small caps can be a choking risk. Keep away from young children.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='Bottle-cap mosaic');
INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'Fold-flat desk tray','Organise','["cardboard box","ruler","marker","paper tape"]'::jsonb,0,'Beginner',15,'Fold a small box panel into a tray for notes, erasers, and little treasures.','["Flatten a clean cardboard box.","Measure and mark a shallow tray.","Fold along the marked lines.","Tape the corners.","Decorate with scrap paper."]'::jsonb,'Use blunt scissors or ask an adult for cutting help.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='Fold-flat desk tray');
INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'Mini marble maze','Play','["cardboard box","paper tubes","tape","marble"]'::jsonb,20,'Intermediate',40,'Build a small marble maze from cardboard and clean paper tubes.','["Remove the box top.","Sketch a winding route.","Tape tube sections as walls.","Test the route with a marble.","Adjust the walls until it works."]'::jsonb,'Small marbles are choking hazards. Use with adult supervision.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='Mini marble maze');
INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'Scrap-paper lantern','Decorate','["glass jar","scrap paper","glue"]'::jsonb,15,'Beginner',25,'Decorate the outside of a clean jar with colourful paper shapes.','["Wash and dry the jar.","Tear or cut paper shapes.","Glue paper on the outside.","Let it dry fully.","Use as a pencil cup or vase."]'::jsonb,'Use only as decoration. Do not add a flame or heat source.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='Scrap-paper lantern');
INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'No-sew bookmark','Read','["fabric scrap","ribbon"]'::jsonb,0,'Beginner',10,'Turn a fabric offcut into a soft bookmark with a simple fold and tie.','["Choose a clean fabric strip.","Fold one end into a point.","Wrap a ribbon around the top.","Tie a loose knot.","Slide it into your book."]'::jsonb,'Use blunt scissors or ask an adult for cutting help.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='No-sew bookmark');
INSERT INTO ideas_catalog (title,category,materials,budget_inr,difficulty,duration_minutes,description,instructions,safety_note)
SELECT 'Fabric pencil wrap','Organise','["fabric scrap","ribbon"]'::jsonb,20,'Intermediate',30,'Wrap pencils in a fabric offcut and tie it closed for a reusable pencil roll.','["Lay pencils along a wide clean fabric scrap.","Fold one edge over the pencils.","Roll the fabric loosely.","Tie with a fabric strip.","Add a label from scrap card."]'::jsonb,'Use blunt scissors or ask an adult for cutting help.'
WHERE NOT EXISTS (SELECT 1 FROM ideas_catalog WHERE title='Fabric pencil wrap');
INSERT INTO challenges (title,description,category,points,starts_at,ends_at,active,created_by)
SELECT 'Make it useful under ₹50','Give one clean everyday item a useful next purpose with materials you already have.','Reuse',60,CURRENT_DATE,CURRENT_DATE+7,TRUE,'lifeloop'
WHERE NOT EXISTS (SELECT 1 FROM challenges WHERE title='Make it useful under ₹50');
INSERT INTO challenges (title,description,category,points,starts_at,ends_at,active,created_by)
SELECT 'Cardboard, reimagined','Make something playful or practical from one clean cardboard box.','Cardboard',75,CURRENT_DATE,CURRENT_DATE+7,TRUE,'lifeloop'
WHERE NOT EXISTS (SELECT 1 FROM challenges WHERE title='Cardboard, reimagined');
INSERT INTO challenges (title,description,category,points,starts_at,ends_at,active,created_by)
SELECT 'One week, less waste','Choose a reuse action each day and share what you learned.','Weekly',100,CURRENT_DATE,CURRENT_DATE+7,TRUE,'lifeloop'
WHERE NOT EXISTS (SELECT 1 FROM challenges WHERE title='One week, less waste');