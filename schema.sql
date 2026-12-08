-- ASSUMED structure: adjust names in server.js if yours differ.
CREATE TABLE METER_REPLACEMENTS (
  ID            NUMBER PRIMARY KEY,
  CUSTOMER_ID   VARCHAR2(30),
  ZONE          VARCHAR2(60),
  OLD_METER_NO  VARCHAR2(30),
  NEW_METER_NO  VARCHAR2(30),
  STATUS        VARCHAR2(10) CHECK (STATUS IN ('PENDING','INSTALLED','FAILED')),
  INSTALL_DATE  DATE,
  FAIL_REASON   VARCHAR2(200)
);
-- Dashboard logins are stored in users.json on the server (see README), not in Oracle.
