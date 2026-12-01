-- Customers and orders. The revenue query is the worked example in the Q1 guide.
CREATE TABLE customers (id INT NOT NULL, name STRING NOT NULL, city STRING, PRIMARY KEY (id));
CREATE TABLE orders (id INT NOT NULL, customer INT NOT NULL, amount INT NOT NULL, day INT NOT NULL,
                     PRIMARY KEY (id));
CREATE TABLE payments (id INT NOT NULL, order_id INT NOT NULL, fee FLOAT, settled BOOL NOT NULL,
                       PRIMARY KEY (id));
STATS customers ROWS 5000 NDV (city 40) NULLS (city 0.05);
STATS orders ROWS 200000 NDV (customer 4800, day 365) RANGE (day 1 365);
STATS payments ROWS 190000 NDV (order_id 190000);

QUERY revenue AS
SELECT c.city, COUNT(*) AS n, SUM(o.amount) AS revenue
FROM customers c JOIN orders o ON o.customer = c.id
WHERE o.day >= 3 AND c.city <> 'Oslo'
GROUP BY c.city
ORDER BY revenue DESC;

QUERY all_customers AS SELECT * FROM customers;
QUERY cities AS SELECT DISTINCT city FROM customers ORDER BY city;
QUERY top_orders AS SELECT id, amount FROM orders ORDER BY amount DESC LIMIT 3;
QUERY priced AS SELECT id, amount * 2 + 3 AS price FROM orders ORDER BY price - day DESC, id ASC;
QUERY local_orders AS
SELECT c.name, o.amount FROM customers AS c, orders AS o
WHERE c.id = o.customer AND (c.city = 'Bergen' OR c.city IS NULL);

QUERY paid_summary AS
SELECT o.customer, COUNT(p.fee) AS fees, SUM(p.fee) AS total, AVG(p.fee) AS average
FROM orders o INNER JOIN payments p ON o.id = p.order_id
WHERE p.settled GROUP BY o.customer HAVING COUNT(p.fee) > 1
ORDER BY SUM(p.fee) DESC, o.customer;

QUERY fee_extremes AS SELECT MIN(fee) AS lowest, MAX(fee) AS highest FROM payments;
QUERY named_customers AS
SELECT name, city IS NOT NULL AS has_city FROM customers WHERE NOT (name = 'D''Arcy');
QUERY range_orders AS
SELECT id, -amount AS refund FROM orders WHERE amount < 10 OR day <= 0 ORDER BY day, amount;
