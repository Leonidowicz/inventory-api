# Inventory

The language of a small shop's warehouse: who works in it, what they may do, what is kept there and how it comes and goes.

## Language

**Worker**:
A person who works in the warehouse and has a record in the system. Every Worker has exactly one role: Administrator or Storekeeper.
_Avoid_: Employee, user, account

**Administrator**:
A Worker who manages Workers and their access, manages Products and records any Movement, including Corrections. Once the first Administrator exists, at least one Active Worker must always be an Administrator.
_Avoid_: Admin, manager, superuser

**Storekeeper**:
A Worker who sees Products, their Stock and their Movements, and records Receipts and Withdrawals.
_Avoid_: Warehouseman, clerk, keeper

**Name**:
What a Worker or a Product is called, for people to read. Different Workers may share the same Name, and so may different Products.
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

**Product**:
A kind of goods the warehouse keeps, identified by its SKU and counted in one Unit.
_Avoid_: Item, good, article

**SKU**:
The unique code people identify a Product by; letter case does not matter. An Administrator chooses it and may change it.
_Avoid_: Article number, product code, barcode

**Unit**:
What a Product is counted in: piece, kilogram, litre or metre. Quantities are always whole numbers of it, and it never changes once the Product has a Movement.
_Avoid_: Measure, unit of measurement

**Movement**:
A permanent record of one change to the Stock of one Product, showing the Worker who recorded it. It is a Receipt, a Withdrawal or a Correction.
_Avoid_: Transaction, operation, stock change

**Receipt**:
A Movement for goods that arrived at the warehouse.
_Avoid_: Delivery, income, purchase

**Withdrawal**:
A Movement for goods that left the warehouse for any reason, such as a sale or damage.
_Avoid_: Write-off, issue, expense

**Correction**:
A Movement that raises or lowers Stock to make up for a mistaken Movement or a mismatch found when counting the goods. It always says why it was made.
_Avoid_: Adjustment, edit, reversal

**Stock**:
How much of a Product is in the warehouse now: the sum of all its Movements. It is never negative.
_Avoid_: Balance, remainder, inventory
