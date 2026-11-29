INSERT INTO public.staff_members
(staff_code, full_name, gender, category, qualification, periods_per_week, academic_year)
VALUES
('28110425004', 'AKEDO Carvin', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 28, '2026/2027'),
('121138270003', 'AKIMANA Alice', 'Female', 'Teacher', 'A2/D6,D7 Teaching', 33, '2026/2027'),
('28110427001', 'BIGIRIMANA Oscar', 'Male', 'Teacher', 'A2/D6,D7 No Teaching', 30, '2026/2027'),
('28110426008', 'BYISHIMO Confience', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 33, '2026/2027'),
('28110426005', 'CYEZAMITIMA Bonte Kairos', 'Female', 'Teacher', 'A2/D6,D7 Teaching', 32, '2026/2027'),
('28110421008', 'CYUZUZO Gisele', 'Female', 'Administrative', 'A2/D6,D7 Teaching', 0, '2026/2027'),
('28110424006', 'ISHIMWE Ernestine', 'Female', 'Teacher', 'A2/D6,D7 No Teaching', 46, '2026/2027'),
('28110418013', 'KALISA Jean Baptiste', 'Male', 'Administrative', 'A2/D6,D7 No Teaching', 0, '2026/2027'),
('11020926002', 'MAJAMBERE JEAN DE DIEU', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 4, '2026/2027'),
('28110425003', 'MUGISHA SAMUEL', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 24, '2026/2027'),
('28110425008', 'MUNYANEZA Alphonse', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 31, '2026/2027'),
('28110426002', 'MUSANGANYA VIVIANE', 'Female', 'Teacher', 'A2/D6,D7 Teaching', 48, '2026/2027'),
('28110427002', 'NDAYISHIMYE Jean De Dieu', 'Male', 'Teacher', 'Others', 0, '2026/2027'),
('28110426003', 'NDORIMANA Gilbert', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 44, '2026/2027'),
('28110425009', 'NIYONIRINGIRA Madeleine', 'Female', 'Teacher', 'A2/D6,D7 Teaching', 2, '2026/2027'),
('28110425005', 'NIYONKURU MAURICE', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 33, '2026/2027'),
('26093626004', 'NSENGIYUMVA Jean Christophe', 'Male', 'Teacher', 'A2/D6,D7 Teaching', 4, '2026/2027'),
('28110426001', 'UWAYEZU IRENE', 'Female', 'Teacher', 'A2/D6,D7 Teaching', 31, '2026/2027'),
('28110422005', 'UWITONZE Agape', 'Female', 'Teacher', 'A2/D6,D7 No Teaching', 59, '2026/2027')
ON CONFLICT (staff_code, academic_year) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    gender = EXCLUDED.gender,
    category = EXCLUDED.category,
    qualification = EXCLUDED.qualification,
    periods_per_week = EXCLUDED.periods_per_week,
    updated_at = now();
