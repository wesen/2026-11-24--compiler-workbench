CREATE TABLE students (id INT, name STRING NOT NULL, active BOOL, PRIMARY KEY (id));
CREATE TABLE courses (id INT NOT NULL, title STRING NOT NULL, credits INT NOT NULL, PRIMARY KEY (id));
CREATE TABLE enrollment (student INT, course INT, grade FLOAT, PRIMARY KEY (student, course));
CREATE TABLE departments (id INT, label STRING, PRIMARY KEY (id));
CREATE TABLE offerings (course INT, department INT, year INT NOT NULL, PRIMARY KEY (course, department, year));

STATS students ROWS 4000 NDV (id 4000, name 3900, active 2) NULLS (active 0.05) RANGE (id 1 4000);
STATS courses ROWS 60 NDV (id 60, title 60, credits 4) RANGE (id 1 60, credits 1 4);
STATS departments ROWS 12 NDV (id 12, label 12) RANGE (id 1 12);
STATS offerings ROWS 240 NDV (course 60, department 12, year 4) RANGE (course 1 60, department 1 12, year 2023 2026);
STATS enrollment ROWS 12000 NDV (student 4000, course 60) NULLS (grade 0.1) RANGE (grade 0.0 4.0);

QUERY active_students AS SELECT id, name FROM students WHERE active = TRUE;
QUERY unknown_status AS SELECT id, NOT active AS inactive FROM students WHERE active IS NULL;
QUERY graded AS SELECT student, course, grade FROM enrollment WHERE grade IS NOT NULL;
QUERY names_by_course AS
SELECT s.name, c.title FROM students s JOIN enrollment e ON s.id = e.student
JOIN courses c ON e.course = c.id ORDER BY c.title, s.name DESC;
QUERY course_stats AS
SELECT course, COUNT(*) AS enrolled, COUNT(grade) AS graded, AVG(grade) AS score, MIN(grade) AS low,
       MAX(grade) AS high
FROM enrollment GROUP BY course HAVING AVG(grade) >= 3.0 ORDER BY score DESC LIMIT 5;

QUERY distinct_credits AS SELECT DISTINCT credits * 2 AS doubled FROM courses ORDER BY (credits * 2) + 1;
QUERY credits_by_student AS
SELECT e.student, SUM(c.credits) AS credits
FROM enrollment e JOIN courses c ON e.course = c.id GROUP BY e.student
HAVING SUM(c.credits) >= 9 ORDER BY credits DESC;

QUERY grade_report AS
SELECT e.student, e.grade, FALSE AND e.grade > 3.0 AS masked, NULL AS note
FROM enrollment e ORDER BY e.grade DESC, e.student;
QUERY department_load AS
SELECT d.label, COUNT(*) AS n
FROM departments d JOIN offerings o ON o.department = d.id
JOIN courses c ON c.id = o.course JOIN enrollment e ON e.course = c.id
JOIN students s ON s.id = e.student
WHERE o.year >= 2025 AND s.active GROUP BY d.label ORDER BY n DESC;

QUERY threshold AS
SELECT course, grade + .25 AS adjusted
FROM enrollment WHERE grade >= 2e0 AND NOT (grade > 4.0 OR grade = NULL)
ORDER BY adjusted, student LIMIT 0;
