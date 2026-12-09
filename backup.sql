PRAGMA defer_foreign_keys=TRUE;
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT DEFAULT 'tentative'
, is_recurring INTEGER DEFAULT 0, day_of_week INTEGER, end_date TEXT, start_time TEXT, end_time TEXT, url TEXT, week_of_month INTEGER);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(5,'2026-12-08','Craft Club','admin-override@westmuir.internal','approved',1,1,NULL,'14:00','16:00','/blog/craft-club/',NULL);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(6,'2026-12-08','Men''s Speakeasy','admin-override@westmuir.internal','approved',1,1,NULL,'14:00','16:00','/blog/speakeasy/',NULL);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(7,'2026-12-08','Yoga Class','admin-override@westmuir.internal','approved',1,1,NULL,'18:00','19:00',NULL,NULL);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(8,'2026-12-08','Tots Time Child minders','admin-override@westmuir.internal','approved',1,2,NULL,'09:30','11:30',NULL,NULL);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(9,'2026-12-08','Dance Class','admin-override@westmuir.internal','approved',1,4,NULL,'18:00','19:00',NULL,NULL);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(10,'2026-12-03','WI','admin-override@westmuir.internal','approved',1,4,NULL,'19:00','21:00',NULL,1);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(12,'2026-12-04','Tots Time','admin-override@westmuir.internal','approved',1,5,NULL,'09:30','11:30',NULL,NULL);
INSERT INTO "bookings" ("id","date","name","email","status","is_recurring","day_of_week","end_date","start_time","end_time","url","week_of_month") VALUES(14,'2026-12-15','Christmas Hamper Prize Draw','admin-override@westmuir.internal','approved',0,NULL,NULL,'19:00','20:00',NULL,NULL);
CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(1,'0001_init_migration.sql','2026-09-22 15:22:24');
INSERT INTO "d1_migrations" ("id","name","applied_at") VALUES(2,'0002_initialize_generator_logs.sql','2026-09-22 15:22:24');
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
);
INSERT INTO "users" ("id","username","password_hash","role") VALUES(1,'admin','4096$8$1$e4eddd911159fd3b9d591c76c79cd087$dfd36b0c79c56475878e53e210056dbbb2f68318d967dd0f9407e92a603f7816cd4edcdf78f3bbaa5c102d5e16cbc8e874221902c3c8af22fa299d444c698756','admin');
CREATE TABLE sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
INSERT INTO "sessions" ("token","user_id","expires_at") VALUES('7a478b42-aaf8-4939-830e-918570c1b863',1,1796811416);
INSERT INTO "sessions" ("token","user_id","expires_at") VALUES('a0099901-3850-4811-8347-666c742443d6',1,1796830101);
CREATE TABLE generator_logs (
    id TEXT PRIMARY KEY,               
    date TEXT NOT NULL,                
    time_start TEXT NOT NULL,          
    time_end TEXT NOT NULL,            
    battery_start REAL,                
    battery_end REAL,
    fuel_start INTEGER,                
    fuel_end INTEGER,
    oil_press_start INTEGER,           
    oil_press_end INTEGER,
    oil_level TEXT,                    
    coolant TEXT,                      
    reason TEXT NOT NULL,              
    initials TEXT NOT NULL,            
    notes TEXT,                        
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('test-1','2025-02-12','13:50','14:34',12.5,14.3,75,66,620,620,'F','F','M','PR','','2026-09-22 15:22:24');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('test-2','2025-03-22','10:50','11:25',12.5,14.7,50,50,670,700,'F','F','R','PR','','2026-09-22 15:22:24');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('test-3','2026-04-02','14:25','14:48',12.2,13.2,50,50,690,710,'F','F','A','PR','Maintenance run as well','2026-09-22 15:22:24');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('test-4','2026-05-18','10:00','11:30',NULL,NULL,37,37,NULL,660,'100','F','S','PR',NULL,'2026-09-22 15:22:24');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('7vnBUuD7s8ej','2026-07-08','14:10','14:35',12.1,12.9,37,37,652,570,'F','F','M','PR',NULL,'2026-09-22 15:37:18');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('FaFwGEnjJ_iu','2026-09-09','14:13','14:45',12.1,13,37,26,652,549,'F','F','M','PR',NULL,'2026-09-22 15:38:06');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('Oa8WCIbv7B4s','2026-05-13','14:06','14:34',12.1,12.9,50,37,640,660,'F','F','M','PR',NULL,'2026-09-22 15:39:33');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('3XKU476dYwb2','2026-03-11','14:19','14:50',12.2,13.1,67,50,700,570,'F','F','M','PR',NULL,'2026-09-22 15:41:45');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('1AmxDlMnUF_w','2026-02-11','14:04','14:44',12.1,13.2,66,66,671,570,'F','F','M','PR',NULL,'2026-09-22 15:43:00');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('ZQYD2Zew6BnT','2025-12-09','14:55','15:18',12.2,13.1,74,74,650,590,'F','F','M','PR',NULL,'2026-09-22 15:44:17');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('6YnzbV1ecEqP','2025-11-12','14:08','14:36',12,13.1,74,74,620,620,'F','F','M','PR',NULL,'2026-09-22 15:45:37');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('QviOYA1T9SJv','2025-10-22','14:53','15:20',12,13,85,85,620,630,'F','F','M','PR',NULL,'2026-09-22 15:50:36');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('lXIdqry9jedH','2025-09-10','14:33','15:00',12.2,12.4,12,12,590,580,'F','F','M','PR','Many cranks - found loose terminal to oil pressure switch.','2026-09-22 15:51:53');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('jXdBDXDbdsDp','2025-08-14','14:04','14:28',12.3,12.8,25,12,620,620,'F','F','M','PR','8 cranks to start','2026-09-22 15:53:42');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('5_Kj8FpH3AgC','2025-07-09','14:34','14:55',12.3,12.9,25,26,650,670,'F','F','M','PR',NULL,'2026-09-22 15:54:58');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('efAHhTBrzAmG','2025-06-11','15:10','15:31',12.3,12.8,37,26,720,620,'F','F','M','PR',NULL,'2026-09-22 15:56:26');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('QeFvNIWBUztl','2025-05-14','14:07','14:45',12.4,14.3,50,37,627,672,'F','F','M','PR',NULL,'2026-09-22 15:57:26');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('jzMZk5ibUWFh','2025-03-12','13:52','14:17',12.4,14.3,66,50,693,659,'F','F','M','PR',NULL,'2026-09-22 15:58:48');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('v8tfqVhTXQSC','2025-02-12','13:50','14:34',12.5,14.3,75,66,620,420,'F','F','M','PR',NULL,'2026-09-22 15:59:34');
INSERT INTO "generator_logs" ("id","date","time_start","time_end","battery_start","battery_end","fuel_start","fuel_end","oil_press_start","oil_press_end","oil_level","coolant","reason","initials","notes","created_at") VALUES('00zqTE4cuofn','2026-11-21','13:30','14:00',12.4,13.3,26,25,585,555,'F','F','M','PR','Replaced battery','2026-12-09 11:09:18');
DELETE FROM sqlite_sequence;
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('bookings',15);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',2);
INSERT INTO "sqlite_sequence" ("name","seq") VALUES('users',1);
CREATE INDEX idx_generator_logs_date ON generator_logs(date DESC);
