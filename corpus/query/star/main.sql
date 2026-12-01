-- A retail fact with product -> category and shop -> region snowflakes.
CREATE TABLE sales (id INT, product INT NOT NULL, shop INT NOT NULL, buyer INT NOT NULL, day INT NOT NULL,
                    units INT NOT NULL, PRIMARY KEY (id));
CREATE TABLE products (id INT, category INT NOT NULL, brand STRING NOT NULL, PRIMARY KEY (id));
CREATE TABLE categories (id INT, label STRING NOT NULL, PRIMARY KEY (id));
CREATE TABLE shops (id INT, region INT NOT NULL, format STRING NOT NULL, PRIMARY KEY (id));
CREATE TABLE regions (id INT, label STRING NOT NULL, PRIMARY KEY (id));
CREATE TABLE buyers (id INT, segment STRING NOT NULL, PRIMARY KEY (id));
CREATE TABLE calendar (id INT, season STRING NOT NULL, PRIMARY KEY (id));

STATS sales ROWS 25000 NDV (id 25000, product 1200, shop 80, buyer 6000, day 365, units 8)
  RANGE (id 1 25000, product 1 1200, shop 1 80, buyer 1 6000, day 1 365, units 1 8);
STATS products ROWS 1200 NDV (id 1200, category 24, brand 60) RANGE (id 1 1200, category 1 24);
STATS categories ROWS 24 NDV (id 24, label 24) RANGE (id 1 24);
STATS shops ROWS 80 NDV (id 80, region 8, format 4) RANGE (id 1 80, region 1 8);
STATS regions ROWS 8 NDV (id 8, label 8) RANGE (id 1 8);
STATS buyers ROWS 6000 NDV (id 6000, segment 20) RANGE (id 1 6000);
STATS calendar ROWS 365 NDV (id 365, season 4) RANGE (id 1 365);

QUERY outdoor_brands AS
SELECT p.brand, COUNT(*) AS n FROM sales f JOIN products p ON f.product = p.id
JOIN categories c ON p.category = c.id
WHERE c.label = 'outdoor' GROUP BY p.brand ORDER BY n DESC, p.brand;

QUERY coast_formats AS
SELECT s.format, SUM(f.units) AS units FROM sales f JOIN shops s ON f.shop = s.id
JOIN regions r ON s.region = r.id
WHERE r.label = 'coast' GROUP BY s.format ORDER BY units DESC, s.format;

QUERY winter_brands AS
SELECT p.brand, COUNT(*) AS n FROM sales f JOIN products p ON f.product = p.id
JOIN calendar d ON f.day = d.id
WHERE d.season = 'winter' GROUP BY p.brand ORDER BY n DESC, p.brand;

QUERY member_categories AS
SELECT c.label, COUNT(*) AS n FROM sales f JOIN products p ON f.product = p.id
JOIN categories c ON p.category = c.id JOIN buyers b ON f.buyer = b.id
WHERE b.segment = 'member' GROUP BY c.label ORDER BY n DESC, c.label;

QUERY garden_regions AS
SELECT r.label, SUM(f.units) AS units FROM sales f JOIN shops s ON f.shop = s.id
JOIN regions r ON s.region = r.id JOIN products p ON f.product = p.id
JOIN categories c ON p.category = c.id
WHERE c.label = 'garden' GROUP BY r.label ORDER BY units DESC, r.label;

QUERY coast_brands AS
SELECT p.brand, COUNT(*) AS n FROM sales f JOIN products p ON f.product = p.id
JOIN shops s ON f.shop = s.id JOIN regions r ON s.region = r.id
WHERE r.label = 'coast' GROUP BY p.brand ORDER BY n DESC, p.brand;

QUERY spring_regions AS
SELECT r.label, COUNT(*) AS n FROM sales f JOIN shops s ON f.shop = s.id
JOIN regions r ON s.region = r.id JOIN calendar d ON f.day = d.id
WHERE d.season = 'spring' GROUP BY r.label ORDER BY n DESC, r.label;

QUERY member_shops AS
SELECT s.format, b.segment, COUNT(*) AS n FROM sales f JOIN shops s ON f.shop = s.id
JOIN regions r ON s.region = r.id JOIN buyers b ON f.buyer = b.id
WHERE r.label = 'coast' AND b.segment = 'member' GROUP BY s.format, b.segment ORDER BY n DESC, s.format, b.segment;

QUERY top_winter_categories AS
SELECT c.label, r.label AS region, SUM(f.units) AS units FROM sales f JOIN products p ON f.product = p.id
JOIN categories c ON p.category = c.id JOIN shops s ON f.shop = s.id
JOIN regions r ON s.region = r.id JOIN calendar d ON f.day = d.id
WHERE r.label = 'coast' AND d.season = 'winter'
GROUP BY c.label, r.label ORDER BY units DESC, c.label, region LIMIT 5;

QUERY outdoor_members AS
SELECT p.brand, s.format, COUNT(*) AS n FROM sales f JOIN buyers b ON f.buyer = b.id
JOIN shops s ON f.shop = s.id JOIN products p ON f.product = p.id JOIN categories c ON p.category = c.id
WHERE b.segment = 'member' AND c.label = 'outdoor'
GROUP BY p.brand, s.format ORDER BY n DESC, p.brand, s.format;
