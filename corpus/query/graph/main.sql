CREATE TABLE vertices (id INT NOT NULL, label STRING, visible BOOL NOT NULL, PRIMARY KEY (id));
CREATE TABLE edges (src INT NOT NULL, dst INT NOT NULL, weight FLOAT, PRIMARY KEY (src, dst));
STATS vertices ROWS 10000 NDV (label 100) NULLS (label 0.5);
STATS edges ROWS 100000 RANGE (weight -2.5 7.5);

QUERY outgoing AS SELECT src, COUNT(*) AS degree FROM edges GROUP BY src ORDER BY degree DESC;
QUERY path2 AS
SELECT a.src, b.dst FROM edges a JOIN edges b ON a.dst = b.src
WHERE a.src <> b.dst;
QUERY path3 AS
SELECT a.src, c.dst, a.weight + b.weight + c.weight AS weight
FROM edges a JOIN edges b ON a.dst = b.src JOIN edges c ON b.dst = c.src
ORDER BY weight ASC LIMIT 8;
QUERY triangle AS
SELECT a.src, a.dst, b.dst AS third FROM edges a JOIN edges b ON a.dst = b.src
JOIN edges c ON b.dst = c.src AND c.dst = a.src WHERE a.src < a.dst AND a.dst < b.dst;

QUERY common_neighbors AS
SELECT a.src, b.src AS other, COUNT(*) AS shared
FROM edges a JOIN edges b ON a.dst = b.dst WHERE a.src < b.src
GROUP BY a.src, b.src HAVING COUNT(*) >= 2 ORDER BY shared DESC;

QUERY two_hops_labeled AS
SELECT s.label AS start_label, t.label AS end_label
FROM vertices s JOIN edges a ON s.id = a.src JOIN edges b ON a.dst = b.src
JOIN vertices t ON b.dst = t.id WHERE s.visible AND t.visible
ORDER BY start_label, end_label;

QUERY path6 AS
SELECT a.src, f.dst
FROM edges a JOIN edges b ON a.dst = b.src JOIN edges c ON b.dst = c.src
JOIN edges d ON c.dst = d.src JOIN edges e ON d.dst = e.src JOIN edges f ON e.dst = f.src;

QUERY visible_pairs AS
SELECT a.id AS start_id, b.id AS end_id FROM vertices a, vertices b
WHERE (a.visible OR b.visible) AND a.id < b.id AND a.label IS NOT NULL;

QUERY endpoint_weights AS
SELECT src, MAX(weight) AS heaviest, SUM(weight) AS total
FROM edges WHERE weight IS NOT NULL GROUP BY src
HAVING SUM(weight) > -1.25 ORDER BY heaviest DESC, src ASC;

QUERY labels AS SELECT DISTINCT label FROM vertices WHERE NOT visible OR label IS NULL;
