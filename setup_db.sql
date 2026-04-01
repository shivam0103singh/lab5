-- Run this script to set up the analytics database
-- mysql -u root -p < setup_db.sql

CREATE DATABASE IF NOT EXISTS analytics;
USE analytics;

CREATE TABLE IF NOT EXISTS sales (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_name VARCHAR(100) NOT NULL,
    revenue DECIMAL(10, 2) NOT NULL,
    sale_date DATE NOT NULL,
    country VARCHAR(100) NOT NULL
);

-- Clear existing data
TRUNCATE TABLE sales;

-- Insert sample data
INSERT INTO sales (product_name, revenue, sale_date, country) VALUES
('Laptop',  1200.00, '2026-02-01', 'Nigeria'),
('Phone',    800.00, '2026-02-05', 'India'),
('Tablet',   300.00, '2026-02-10', 'Nigeria'),
('Monitor',  450.00, '2026-02-12', 'USA'),
('Keyboard',  85.00, '2026-02-14', 'India'),
('Mouse',     45.00, '2026-02-15', 'USA'),
('Headphones',150.00,'2026-02-18', 'UK'),
('Webcam',   120.00, '2026-02-20', 'Nigeria'),
('SSD',      200.00, '2026-02-22', 'India'),
('Router',   170.00, '2026-02-25', 'UK');

SELECT * FROM sales;
