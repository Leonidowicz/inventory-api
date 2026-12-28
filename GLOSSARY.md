# Inventory

The language of a small shop's warehouse: who works in it and what they may do.

## Language

**Worker**:
A person who works in the warehouse and has a record in the system. Every Worker has exactly one role: Administrator or Storekeeper.
_Avoid_: Employee, user, account

**Administrator**:
A Worker who manages Workers and their access. Once the first Administrator exists, at least one Active Worker must always be an Administrator.
_Avoid_: Admin, manager, superuser

**Storekeeper**:
A Worker without the right to manage Workers.
_Avoid_: Warehouseman, clerk, keeper

**Name**:
What a Worker is called, for people to read. Different Workers may share the same Name.
_Avoid_: Display name, full name

**Login**:
The unique identifier a Worker signs in with; letter case does not matter. It never changes and is never given to another Worker, even after deactivation.
_Avoid_: Username, email, nickname

**Session**:
The period during which a signed-in Worker is recognised by the system. A Worker has at most one Session, and it lasts no longer than seven days.
_Avoid_: Token, connection

**Active Worker**:
A Worker who is allowed to sign in. Every new Worker is active.
_Avoid_: Enabled, signed-in, online

**Deactivated Worker**:
A Worker whose access has been withdrawn, for example after leaving the job, while their record is kept. An Administrator can make them active again.
_Avoid_: Deleted, blocked, fired
