/*
 * The 15-week curriculum: Accounting (Fridays), QuickBooks Online (Tuesdays)
 * and Disciple Soft Skills (Wednesdays).
 *
 * This is starter content. Links with an empty url show as "link coming soon"
 * until MRP supplies the real material. Staff can change every part of each
 * week from Staff → Edit site content, without editing this file.
 */
(function () {
  var TESTDRIVE = 'https://qbo.intuit.com/redir/testdrive';
  var ACC = 'Accounting', QBO = 'QuickBooks Online', SOFT = 'Disciple Soft Skills';

  function Q(q, options, answer, explain) { return { q: q, options: options, answer: answer, explain: explain }; }
  function T(term, def) { return { term: term, def: def }; }
  function session(course, topic, points) { return { course: course, topic: topic, points: points }; }
  function study(list) {
    var days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], mins = [75, 75, 60, 75, 75];
    return list.map(function (task, i) { return { day: days[i], task: task, mins: mins[i] }; });
  }

  function week(o) {
    var acc = o.sessions[2], qbo = o.sessions[0], soft = o.sessions[1];
    return {
      title: o.title,
      summary: o.summary,
      objectives: o.objectives,
      sessions: o.sessions,
      materials: [
        { type: 'Video', label: 'Accounting lesson: ' + acc.topic, url: '' },
        { type: 'Reading', label: o.reading, url: '' },
        { type: 'Video', label: 'QuickBooks Online tutorial: ' + qbo.topic, url: '' },
        { type: 'Practice', label: o.practice + ' (QuickBooks Online test drive company)', url: TESTDRIVE },
        { type: 'Reading', label: 'Soft Skills reading: ' + soft.topic, url: '' },
        { type: 'Slides', label: 'Session slides for this week (all three courses)', url: '' }
      ].concat(o.extraMaterials || []),
      study: study(o.study),
      terms: o.terms,
      quiz: o.quiz,
      test: o.test || '',
      note: o.note || '',
      assignment: o.assignment
    };
  }

  window.HUB_CURRICULUM = [
    /* ---------------- Week 1 ---------------- */
    week({
      title: 'Welcome to bookkeeping and accounting',
      summary: 'Get to know the programme, your Teaching Assistant and your cohort. Learn what bookkeepers and accountants do, meet the accounting equation, and take your first look around QuickBooks Online.',
      objectives: [
        'Explain the difference between bookkeeping and accounting',
        'Name the main users of financial information and what they need',
        'State the accounting equation: Assets = Liabilities + Equity',
        'Open the QuickBooks Online test drive and find the main menus',
        'Set three personal goals and a weekly study routine'
      ],
      sessions: [
        session(QBO, 'Welcome to QuickBooks Online', ['What QuickBooks Online is and who uses it', 'Opening the test drive company', 'The dashboard, left menu, gear menu and + New button', 'Searching for transactions and customers']),
                session(SOFT, 'Introduction to soft skills', ['What soft skills are and how they differ from technical skills', 'Why soft skills matter for working with others and career growth', 'Course structure: readings, skill discussions, action plans and reflection', 'Complete the pre-course self-assessment']),
        session(ACC, 'What is accounting?', ['Bookkeeping, accounting and auditing compared', 'Users of financial statements: owners, lenders, managers, government', 'Types of business: sole proprietorship, partnership, corporation', 'The accounting equation introduced'])
      ],
      reading: 'Learn Accounting for Free: Chapter 1, Introduction to accounting',
      practice: 'Explore the Dashboard, Sales, Expenses and Reports menus',
      study: [
        'Read the About page and programme guidelines. Write down three goals for the internship and share them with your TA.',
        'Watch the accounting lesson video and write a one-paragraph definition of bookkeeping and accounting in your own words.',
        'Open the QuickBooks Online test drive. Find the Dashboard, Sales, Expenses and Reports, and practise using + New.',
        'Read Chapter 1. List five local businesses and, for each, one thing it owns (an asset) and one thing it owes (a liability).',
        'Complete the self-check quiz below and submit this week’s assignment. Message your TA with any questions.'
      ],
      terms: [
        T('Bookkeeping', 'Recording day-to-day financial transactions accurately and in order.'),
        T('Accounting', 'Analysing, summarising and reporting financial information to help people make decisions.'),
        T('Asset', 'A resource the business owns or controls that will bring future benefit, such as cash, equipment or inventory.'),
        T('Liability', 'An amount the business owes to others, such as a bank loan or unpaid supplier bills.'),
        T('Equity', 'The owner’s claim on the business: what is left when liabilities are subtracted from assets.')
      ],
      quiz: [
        Q('Which is the accounting equation?', ['Assets = Liabilities + Equity', 'Assets = Revenue − Expenses', 'Equity = Assets + Liabilities', 'Liabilities = Assets + Equity'], 0, 'Everything a business owns (assets) is financed either by creditors (liabilities) or by the owners (equity).'),
        Q('Which of these is a liability?', ['Cash in the bank', 'A delivery van', 'A loan from the bank', 'Inventory'], 2, 'A loan is money the business owes, so it is a liability. The others are assets.'),
        Q('Recording daily sales and purchases is mainly the job of…', ['An auditor', 'A bookkeeper', 'A tax inspector', 'An investor'], 1, 'Bookkeepers record transactions; accountants analyse and report on them.'),
        Q('In QuickBooks Online, where do you start creating a new invoice, bill or expense?', ['The Reports menu', 'The + New button', 'The Help menu', 'Account settings'], 1, 'The + New button is the starting point for creating most transactions.')
      ],
      assignment: { course: 'Accounting', task: 'Accounting equation worksheet', details: 'For each of the 10 transactions on the worksheet, show the effect on assets, liabilities and equity, and check that the equation still balances after each one.' }
    }),

    /* ---------------- Week 2 ---------------- */
    week({
      title: 'Account types and the chart of accounts',
      summary: 'Learn the five types of accounts and how revenue and expenses change equity. Build a chart of accounts on paper and then set one up in QuickBooks Online.',
      objectives: [
        'Classify any account as an asset, liability, equity, revenue or expense',
        'Use the expanded accounting equation',
        'Design a simple numbered chart of accounts',
        'Add, edit and make accounts inactive in QuickBooks Online',
        'Practise active listening and summarising'
      ],
      sessions: [
        session(QBO, 'Company setup and the chart of accounts', ['Company settings: name, address, fiscal year', 'Account types and detail types in QuickBooks Online', 'Adding, editing and making accounts inactive', 'Why you should not delete accounts that have history']),
                session(SOFT, 'Self Development', ['Commit to continuous learning and improvement', 'Seek feedback and coaching while developing new skills', 'Find reliable ways to learn unfamiliar information', 'Choose one action to develop a skill or habit']),
        session(ACC, 'The five account types', ['Assets, liabilities, equity, revenue and expenses', 'How revenue and expenses affect equity', 'The expanded accounting equation', 'Building a chart of accounts with account numbers'])
      ],
      reading: 'Learn Accounting for Free: Chapter 2, Accounts and the chart of accounts',
      practice: 'Add five new accounts with the correct account and detail types',
      study: [
        'Review your notes from Friday. Classify the 20 accounts on the practice sheet into the five account types.',
        'Watch the QuickBooks Online chart of accounts tutorial. In the test drive, add five accounts and make one inactive.',
        'Read the listening article. Have a short conversation with a family member or friend and summarise what they said back to them.',
        'Read Chapter 2. Draft a numbered chart of accounts (at least 20 accounts) for a small bakery.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Revenue', 'Income earned from selling goods or services.'),
        T('Expense', 'A cost of running the business and earning revenue, such as rent or wages.'),
        T('Chart of accounts', 'The organised, numbered list of all the accounts a business uses.'),
        T('Expanded accounting equation', 'Assets = Liabilities + Owner’s capital − Drawings + Revenue − Expenses.'),
        T('Drawings', 'Money or goods the owner takes out of the business for personal use.')
      ],
      quiz: [
        Q('Rent paid for the office is a(n)…', ['Asset', 'Liability', 'Revenue', 'Expense'], 3, 'Rent is a cost of running the business, so it is an expense.'),
        Q('Revenue increases which part of the accounting equation?', ['Liabilities', 'Equity', 'It has no effect', 'It decreases assets'], 1, 'Revenue increases owner’s equity, usually together with an asset such as cash or accounts receivable.'),
        Q('In a common numbering system, accounts that start with 1 are…', ['Assets', 'Liabilities', 'Revenue', 'Expenses'], 0, 'A common scheme: 1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx revenue, 5xxx–6xxx expenses.'),
        Q('In QuickBooks Online, what should you do with an account you no longer use but that has past transactions?', ['Delete it', 'Make it inactive', 'Rename it "Old"', 'Merge it with Cash'], 1, 'Making it inactive hides it from lists but keeps its history intact.')
      ],
      assignment: { course: 'QuickBooks', task: 'Chart of accounts setup', details: 'In the test drive company, add the 8 accounts on the worksheet with the correct account and detail types. Put screenshots of your chart of accounts in a document and share the link.' }
    }),

    /* ---------------- Week 3 ---------------- */
    week({
      title: 'Debits, credits and double-entry',
      summary: 'Master the rules of debit and credit, the foundation of all bookkeeping. Practise with T-accounts, set up customers and products in QuickBooks Online, and learn to write professional emails.',
      objectives: [
        'Explain double-entry bookkeeping',
        'Apply the debit and credit rules to each account type',
        'Record transactions in T-accounts',
        'Add customers and products/services in QuickBooks Online',
        'Write a clear, professional email'
      ],
      sessions: [
        session(QBO, 'Customers and products/services', ['Adding customers and their contact details', 'Products compared with services and non-inventory items', 'Setting prices and income accounts on items', 'Filtering and searching the customer list']),
                session(SOFT, 'Personal Effectiveness', ['Use time and energy effectively', 'Set priorities and focus on the critical few', 'Meet goals and commitments without wasting others’ time', 'Choose one action to improve personal effectiveness']),
        session(ACC, 'Debits and credits', ['Double-entry: every transaction has two sides', 'Debit means left, credit means right', 'Normal balances for each account type', 'T-account practice'])
      ],
      reading: 'Learn Accounting for Free: Chapter 3, Debits and credits',
      practice: 'Add three customers and four products/services',
      study: [
        'Make a debit/credit rules table from memory, then check it against your notes. Repeat until it is perfect.',
        'Watch the QuickBooks Online customers tutorial. Add three customers and four products/services in the test drive.',
        'Read the professional email guide. Rewrite a poorly written sample email so that it is clear and polite.',
        'Read Chapter 3. Complete the 15 T-account practice transactions and check that debits equal credits.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Debit', 'An entry on the left side of an account. It increases assets and expenses and decreases liabilities, equity and revenue.'),
        T('Credit', 'An entry on the right side of an account. It increases liabilities, equity and revenue and decreases assets and expenses.'),
        T('Double-entry', 'The system in which every transaction is recorded with equal debits and credits in at least two accounts.'),
        T('Normal balance', 'The side (debit or credit) on which an account increases.'),
        T('T-account', 'A simple drawing of an account shaped like a T, with debits on the left and credits on the right.')
      ],
      quiz: [
        Q('Which accounts normally have a debit balance?', ['Liabilities and revenue', 'Assets and expenses', 'Equity and revenue', 'Liabilities and equity'], 1, 'Assets and expenses increase with debits; liabilities, equity and revenue increase with credits.'),
        Q('The business buys equipment for $500 cash. What is the entry?', ['Debit Cash, credit Equipment', 'Debit Equipment, credit Cash', 'Debit Equipment, credit Revenue', 'Debit Expense, credit Equipment'], 1, 'Equipment (an asset) increases with a debit; Cash (an asset) decreases with a credit.'),
        Q('In double-entry bookkeeping, total debits must…', ['Be greater than total credits', 'Equal total credits', 'Equal total assets', 'Be zero'], 1, 'Every entry balances, so total debits always equal total credits.'),
        Q('Which is the best subject line for an email to your TA?', ['Hi', 'Question', 'Week 3 assignment: question about T-accounts', '(no subject)'], 2, 'A specific subject line tells the reader what the email is about before they open it.')
      ],
      assignment: { course: 'Soft Skills', task: 'Professional email practice', details: 'Write a professional email to your TA introducing yourself, your goals for the internship and one question about the course. Paste it into a document and share the link.' }
    }),

    /* ---------------- Week 4 ---------------- */
    week({
      title: 'Journal entries and the general ledger',
      summary: 'Move from T-accounts to a proper journal and general ledger using real source documents. In QuickBooks Online, record sales with invoices, sales receipts and payments.',
      objectives: [
        'Identify common source documents',
        'Write correctly formatted journal entries',
        'Post journal entries to the general ledger',
        'Create invoices, sales receipts, payments and deposits in QuickBooks Online',
        'Plan your six hours of independent study each week'
      ],
      sessions: [
        session(QBO, 'Sales: invoices, receipts and payments', ['Creating and sending invoices', 'Sales receipts for immediate payment', 'Receiving payments against invoices', 'Recording bank deposits']),
                session(SOFT, 'Listening', ['Practise attentive and active listening', 'Be patient and accurately restate others’ views', 'Attend to spoken words and non-verbal cues', 'Identify one listening habit to improve']),
        session(ACC, 'Recording transactions', ['Source documents: invoices, receipts, bank statements', 'Journal entry format: date, accounts, amounts, description', 'Posting to the general ledger', 'Running balances'])
      ],
      reading: 'Learn Accounting for Free: Chapter 4, The journal and the ledger',
      practice: 'Create two invoices, one sales receipt and receive one payment',
      study: [
        'Make a weekly study timetable for the rest of the programme and share it with your TA.',
        'Watch the QuickBooks Online sales tutorial. Create two invoices, one sales receipt, receive a payment and record the deposit.',
        'Read the time-management article. Track how you spend your time for one day and note one change you will make.',
        'Read Chapter 4. Journalise the 12 practice transactions and post them to a general ledger.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Source document', 'The original record of a transaction, such as an invoice, receipt or bank statement.'),
        T('Journal', 'A chronological record of transactions, written as debits and credits.'),
        T('General ledger', 'The collection of all accounts, showing every transaction and the balance of each account.'),
        T('Posting', 'Transferring amounts from the journal to the accounts in the ledger.'),
        T('Undeposited funds', 'A QuickBooks Online holding account for payments received but not yet deposited in the bank (called "Payments to deposit" in newer versions).')
      ],
      quiz: [
        Q('Which step comes first when recording a transaction?', ['Posting to the ledger', 'Preparing the trial balance', 'Analysing the source document', 'Preparing financial statements'], 2, 'You start by analysing the source document to decide which accounts are affected.'),
        Q('A customer pays at the time of sale. In QuickBooks Online you should create a…', ['Invoice', 'Sales receipt', 'Bill', 'Estimate'], 1, 'A sales receipt records the sale and the payment together. Invoices are for sales paid later.'),
        Q('Services of $800 performed on credit. What is the entry?', ['Debit Accounts receivable, credit Service revenue', 'Debit Cash, credit Service revenue', 'Debit Service revenue, credit Accounts receivable', 'Debit Accounts payable, credit Service revenue'], 0, 'The customer now owes you (receivable increases) and you have earned revenue.'),
        Q('How is the general ledger organised?', ['By date only', 'By account, showing each account’s balance', 'By customer', 'By bank statement'], 1, 'The journal is in date order; the ledger groups everything by account.')
      ],
      assignment: { course: 'Accounting', task: 'Journal entries and ledger', details: 'Record the 12 transactions for Sunrise Cleaning in a general journal, post them to T-accounts or a ledger, and show the ending balance of every account.' }
    }),

    /* ---------------- Week 5 ---------------- */
    week({
      title: 'The trial balance and finding errors',
      summary: 'Prepare a trial balance, learn what it can and cannot prove, and track down common errors. In QuickBooks Online, handle vendors, bills and expenses.',
      objectives: [
        'Prepare a trial balance from the ledger',
        'Explain the limits of a trial balance',
        'Find and correct transposition, omission and wrong-account errors',
        'Enter vendors, bills, bill payments and expenses in QuickBooks Online',
        'Apply integrity and confidentiality in financial work'
      ],
      sessions: [
        session(QBO, 'Vendors and expenses', ['Adding vendors', 'Entering bills and paying bills', 'Expenses and cheques for immediate payments', 'The accounts payable aging report']),
                session(SOFT, 'Follow-Up and Initiative', ['Monitor progress on assignments and commitments', 'Complete work on time with little supervision', 'Take action when opportunities or problems arise', 'Practise one follow-up or initiative action']),
        session(ACC, 'The trial balance', ['Preparing a trial balance from the ledger', 'What a balanced trial balance proves and does not prove', 'Common errors: transposition, omission, wrong account', 'Finding and correcting errors'])
      ],
      reading: 'Learn Accounting for Free: Chapter 5, The trial balance',
      practice: 'Add two vendors, enter two bills and pay one of them',
      study: [
        'Prepare a trial balance from your week 4 ledger. If it does not balance, find out why.',
        'Watch the QuickBooks Online vendors tutorial. Add two vendors, enter two bills, pay one, and run the A/P aging report.',
        'Read the ethics case study and write down what you would do in that situation, and why.',
        'Read Chapter 5. Work through the error-hunting exercise and correct each error with a journal entry.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Trial balance', 'A list of every ledger account and its balance, used to check that total debits equal total credits.'),
        T('Transposition error', 'Two digits swapped, such as 54 written as 45. The difference is always divisible by 9.'),
        T('Error of omission', 'A transaction that was left out completely. The trial balance still balances.'),
        T('Accounts payable', 'Amounts the business owes to suppliers for goods or services bought on credit.'),
        T('Bill', 'In QuickBooks Online, a record of an amount owed to a vendor that will be paid later.')
      ],
      quiz: [
        Q('A trial balance that balances proves that…', ['There are no errors', 'Total debits equal total credits', 'Every transaction was recorded', 'Every account is correct'], 1, 'It only proves debits equal credits. Omissions or wrong-account errors can still exist.'),
        Q('You recorded $72 instead of $27. The difference ($45) is divisible by…', ['7', '9', '5', '4'], 1, 'Transposition errors always create a difference that is divisible by 9.'),
        Q('A supplier invoice you will pay next month should be entered in QuickBooks Online as a…', ['Expense', 'Bill', 'Invoice', 'Deposit'], 1, 'Bills track amounts owed to vendors (accounts payable) until they are paid.'),
        Q('You find a mistake you made in a client’s books. What should you do?', ['Hide it', 'Wait to see if anyone notices', 'Tell your supervisor and correct it properly', 'Delete the transaction history'], 2, 'Integrity means owning mistakes and correcting them properly.')
      ],
      assignment: { course: 'QuickBooks', task: 'Sales and expenses workflow', details: 'In the test drive: create 3 invoices, receive 2 payments, enter 2 bills and pay one. Export the Accounts Receivable and Accounts Payable aging reports and share them.' }
    }),

    /* ---------------- Week 6 ---------------- */
    week({
      title: 'Adjusting entries',
      summary: 'Understand accrual accounting and make the adjusting entries needed at the end of each period. Connect bank feeds in QuickBooks Online and learn to work well in a team.',
      objectives: [
        'Compare the cash and accrual bases of accounting',
        'Record accruals, deferrals and depreciation',
        'Calculate straight-line depreciation',
        'Categorise and match bank feed transactions and create bank rules',
        'Contribute effectively to a team task'
      ],
      sessions: [
        session(QBO, 'Banking: bank feeds and categorising', ['Connecting bank and credit card accounts', 'The For Review and Categorised tabs', 'Matching compared with adding transactions', 'Creating bank rules']),
                session(SOFT, 'Confidence', ['Recognise your capabilities and choose an effective approach', 'Build confidence in decisions and opinions', 'Respond constructively to challenging tasks', 'Identify one way to strengthen confidence']),
        session(ACC, 'Adjusting entries', ['Accrual basis compared with cash basis', 'Accrued revenues and accrued expenses', 'Prepaid expenses and unearned revenue', 'Depreciation basics (straight-line)'])
      ],
      reading: 'Learn Accounting for Free: Chapter 6, Adjusting entries',
      practice: 'Categorise ten bank feed transactions and create one bank rule',
      study: [
        'Review Friday’s notes. For each of the four kinds of adjustment, write one example from everyday life.',
        'Watch the bank feeds tutorial. In the test drive, categorise ten transactions, match two and create one bank rule.',
        'Meet your study partner online and complete the team exercise together.',
        'Read Chapter 6. Complete the eight adjusting-entry problems.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Accrual basis', 'Recording revenue when it is earned and expenses when they are incurred, whether or not cash has changed hands.'),
        T('Prepaid expense', 'A cost paid in advance, recorded as an asset and expensed over time (e.g. insurance).'),
        T('Unearned revenue', 'Cash received before the work is done. It is a liability until the revenue is earned.'),
        T('Depreciation', 'Spreading the cost of a long-term asset over its useful life.'),
        T('Bank rule', 'A QuickBooks Online setting that categorises matching bank transactions automatically.')
      ],
      quiz: [
        Q('Under the accrual basis, revenue is recorded when…', ['Cash is received', 'It is earned', 'The customer is invoiced next year', 'The year ends'], 1, 'Accrual accounting records revenue when it is earned, not when cash arrives.'),
        Q('A business pays 12 months of insurance in advance. When paid, it is recorded as…', ['An expense', 'A prepaid expense (asset)', 'A liability', 'Revenue'], 1, 'It is an asset that is used up, and expensed month by month through adjusting entries.'),
        Q('Equipment costs $10,000, has no salvage value and a 5-year life. Yearly straight-line depreciation is…', ['$1,000', '$2,000', '$5,000', '$10,000'], 1, '$10,000 ÷ 5 years = $2,000 per year.'),
        Q('In QuickBooks Online bank feeds, "Match" means…', ['Creating a new transaction', 'Linking the bank line to a transaction already in QuickBooks', 'Deleting the bank line', 'Excluding the transaction'], 1, 'Matching avoids recording the same transaction twice.')
      ],
      assignment: { course: 'Soft Skills', task: 'Team reflection', details: 'With your study partner, complete the team exercise, then each write a 300-word reflection on what worked well and what you would do differently next time.' }
    }),

    /* ---------------- Week 7 ---------------- */
    week({
      title: 'Financial statements',
      summary: 'Turn an adjusted trial balance into the three core financial statements and see how they connect. Reconcile a bank account in QuickBooks Online and learn to use feedback to grow.',
      objectives: [
        'Prepare an income statement, statement of owner’s equity and balance sheet',
        'Explain how the three statements connect',
        'Reconcile a bank account in QuickBooks Online',
        'Receive feedback calmly and act on it',
        'Begin reviewing for the Accounting milestone test'
      ],
      sessions: [
        session(QBO, 'Reconciling accounts', ['Why you should reconcile every month', 'Reconciling a bank account step by step', 'Fixing discrepancies', 'Reconciliation reports']),
                session(SOFT, 'Being a Quick Study and Adaptability', ['Learn and apply new information quickly', 'Build on existing knowledge to solve unfamiliar tasks', 'Adjust routines and behaviour when circumstances change', 'Choose one action to practise quick learning or adaptability']),
        session(ACC, 'Preparing financial statements', ['The income statement', 'The statement of owner’s equity', 'The balance sheet', 'How the statements connect, and milestone test review'])
      ],
      reading: 'Learn Accounting for Free: Chapter 7, Financial statements',
      practice: 'Reconcile the checking account for one month',
      study: [
        'Using the adjusted trial balance from week 6, prepare all three financial statements.',
        'Watch the reconciliation tutorial and reconcile the checking account in the test drive.',
        'Read the growth mindset article. Write down one piece of feedback you have received and how you will act on it.',
        'Read Chapter 7 and start the milestone test review sheet (chapters 1–7).',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Income statement', 'Shows revenue, expenses and net income (or loss) for a period of time.'),
        T('Balance sheet', 'Shows assets, liabilities and equity at a specific date.'),
        T('Statement of owner’s equity', 'Shows how equity changed during the period: capital, plus net income, less drawings.'),
        T('Net income', 'Revenue minus expenses, when revenue is greater.'),
        T('Reconciliation', 'Comparing your records with the bank statement and explaining every difference.')
      ],
      quiz: [
        Q('Which statement shows revenue and expenses for a period?', ['Balance sheet', 'Income statement', 'Statement of owner’s equity', 'Trial balance'], 1, 'The income statement reports performance over a period.'),
        Q('Revenue is $12,000 and expenses are $8,500. Net income is…', ['$20,500', '$3,500', '$8,500', '−$3,500'], 1, '$12,000 − $8,500 = $3,500.'),
        Q('The balance sheet shows the financial position…', ['Over a whole year', 'At a specific date', 'For cash only', 'For next month'], 1, 'It is a snapshot at a point in time, e.g. "as of 31 October".'),
        Q('When you finish a reconciliation, the difference should be…', ['Equal to the bank balance', '$0.00', 'Positive', 'Equal to net income'], 1, 'A $0.00 difference means your books agree with the statement.')
      ],
      note: 'Your BookSmartsPro invitation should arrive around week 7 or 8. Accept it as soon as it arrives, before it expires.',
      assignment: { course: 'Accounting', task: 'Financial statements set', details: 'Using the adjusted trial balance provided, prepare an income statement, a statement of owner’s equity and a balance sheet for the month.' }
    }),

    /* ---------------- Week 8 ---------------- */
    week({
      title: 'Closing the books and the accounting cycle',
      summary: 'Complete the accounting cycle with closing entries, and sit the Accounting milestone test. In QuickBooks Online, learn to run, customise and save reports.',
      objectives: [
        'Tell temporary accounts from permanent accounts',
        'Record closing entries and prepare a post-closing trial balance',
        'Describe every step of the accounting cycle',
        'Customise, save and export reports in QuickBooks Online',
        'Pass the Accounting milestone test (80% or higher)'
      ],
      sessions: [
        session(QBO, 'Reports', ['Profit and Loss, Balance Sheet, A/R and A/P aging', 'Changing date ranges, columns and filters', 'Saving customised reports', 'Exporting to Excel and PDF']),
                session(SOFT, 'Effective Communicator', ['Communicate clearly, thoroughly, concisely and on time', 'Adapt communication to the audience', 'Practise effective speaking and presentation skills', 'Choose one communication action to practise']),
        session(ACC, 'Closing entries and the accounting cycle', ['Temporary compared with permanent accounts', 'Closing revenue, expenses and drawings', 'The post-closing trial balance', 'The full accounting cycle, from start to finish'])
      ],
      reading: 'Learn Accounting for Free: Chapter 8, Closing entries',
      practice: 'Customise and save a Profit and Loss report by month',
      study: [
        'Finish the milestone test review sheet. Note any topics you are unsure about and ask your TA.',
        'Watch the reports tutorial. Customise a Profit and Loss by month and save it.',
        'Read the problem-solving article and apply its steps to a problem from your own life.',
        'Read Chapter 8. Record closing entries for the practice company and prepare a post-closing trial balance.',
        'Complete the Accounting milestone test before the deadline, then take the self-check quiz and submit the assignment.'
      ],
      terms: [
        T('Temporary account', 'An account closed at the end of each period: revenue, expenses and drawings.'),
        T('Permanent account', 'An account whose balance carries forward: assets, liabilities and capital.'),
        T('Closing entries', 'Entries that reset temporary accounts to zero and move net income into equity.'),
        T('Post-closing trial balance', 'A trial balance prepared after closing; it contains only permanent accounts.'),
        T('Accounting cycle', 'Analyse, journalise, post, trial balance, adjust, prepare statements, close.')
      ],
      quiz: [
        Q('Which account is closed at the end of the period?', ['Cash', 'Accounts payable', 'Service revenue', 'Equipment'], 2, 'Revenue, expenses and drawings are temporary accounts.'),
        Q('After closing, revenue and expense accounts have a balance of…', ['Their original amount', 'Zero', 'Net income', 'Total equity'], 1, 'Closing resets temporary accounts to zero for the next period.'),
        Q('Net income is closed (transferred) into…', ['Cash', 'Owner’s capital or retained earnings', 'Accounts receivable', 'Revenue'], 1, 'Profit increases the owner’s claim on the business.'),
        Q('To show a Profit and Loss by month in QuickBooks Online, you…', ['Run the Balance Sheet instead', 'Set "Display columns by" to Months', 'Export to Excel and edit it', 'Open the audit log'], 1, 'The "Display columns by" option splits the report into months.')
      ],
      test: 'Accounting milestone test this week. It covers chapters 1–8. The pass mark is 80%, and the test closes at the deadline.',
      assignment: { course: 'QuickBooks', task: 'Custom reports pack', details: 'Create and save a customised Profit and Loss by month and a Balance Sheet comparison report in the test drive. Export both to PDF and share them.' }
    }),

    /* ---------------- Week 9 ---------------- */
    week({
      title: 'Cash, bank reconciliation and internal controls',
      summary: 'Protect a business’s cash with internal controls, and prepare a bank reconciliation by hand. Set up sales tax in QuickBooks Online and learn the basics of excellent client service.',
      objectives: [
        'Describe key internal controls over cash',
        'Prepare a bank reconciliation by hand, with the journal entries it requires',
        'Run a petty cash fund',
        'Set up and report sales tax in QuickBooks Online',
        'Respond professionally to client questions and complaints'
      ],
      sessions: [
        session(QBO, 'Sales tax', ['Turning on sales tax', 'Tax rates and tax agencies', 'Taxable and non-taxable items and customers', 'The sales tax liability report and recording payments']),
                session(SOFT, 'Interpersonal Savvy', ['Build rapport and constructive relationships with different people', 'Use diplomacy, tact and respect', 'Listen and value others’ perspectives', 'Practise responding calmly in a difficult interaction']),
        session(ACC, 'Cash and internal controls', ['Internal controls: segregation of duties, authorisation, documentation', 'Bank reconciliation: deposits in transit, outstanding checks, bank fees', 'The petty cash fund', 'Fraud red flags'])
      ],
      reading: 'Learn Accounting for Free: Chapter 9, Cash and internal controls',
      practice: 'Turn on sales tax and create a taxable invoice',
      study: [
        'List five internal controls you have seen in shops, churches or businesses you know.',
        'Watch the sales tax tutorial. Turn on sales tax in the test drive and create one taxable invoice.',
        'Read the customer service article. Write a reply to an unhappy client using the steps from Wednesday.',
        'Read Chapter 9 and complete the two bank reconciliation problems, including the journal entries.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Internal control', 'A policy or procedure that protects assets and keeps records accurate.'),
        T('Segregation of duties', 'Splitting authorising, recording and handling assets between different people.'),
        T('Deposit in transit', 'A deposit recorded in the books but not yet shown on the bank statement.'),
        T('Outstanding check', 'A check written and recorded that has not yet cleared the bank.'),
        T('Petty cash', 'A small fund of cash kept on hand for minor expenses.')
      ],
      quiz: [
        Q('A deposit in transit is…', ['Recorded by the bank but not by the business', 'Recorded by the business but not yet by the bank', 'A bounced check', 'A bank fee'], 1, 'On the reconciliation it is added to the bank balance.'),
        Q('A bank service fee appears on the statement. In the books it should be…', ['Ignored', 'Added to the bank balance', 'Recorded as an expense', 'Recorded as revenue'], 2, 'The business did not know about the fee until the statement arrived, so it must record it.'),
        Q('Segregation of duties means…', ['One person handles all cash tasks', 'Different people authorise, record and hold assets', 'Accountants work alone', 'Cash is split into envelopes'], 1, 'Separating duties makes fraud and errors harder to hide.'),
        Q('Sales tax collected from customers is a…', ['Revenue', 'Expense', 'Liability', 'Asset'], 2, 'It is owed to the tax agency until paid.')
      ],
      assignment: { course: 'Soft Skills', task: 'Client communication responses', details: 'Write replies to the three client messages on the worksheet (a late payment, a confused question and a complaint), using the customer service principles from Wednesday’s session.' }
    }),

    /* ---------------- Week 10 ---------------- */
    week({
      title: 'Receivables and payables',
      summary: 'Manage money owed to and by the business: aging, bad debts and payment terms. Get an overview of payroll and contractors in QuickBooks Online, and polish your virtual meeting skills.',
      objectives: [
        'Prepare and interpret an accounts receivable aging schedule',
        'Record bad debts using the allowance and direct write-off methods',
        'Calculate early-payment discounts such as 2/10, n/30',
        'Explain how payroll and contractor payments work in QuickBooks Online',
        'Follow good etiquette in virtual meetings'
      ],
      sessions: [
        session(QBO, 'Payroll and contractors overview', ['Employees compared with contractors', 'Payroll setup overview', 'Paying contractors and tracking them for 1099 forms', 'Payroll reports']),
                session(SOFT, 'Remote work and virtual meeting etiquette', ['Prepare your workspace and technology', 'Use professional camera, microphone and chat etiquette', 'Stay engaged and communicate reliably while working remotely', 'Coordinate work across time zones']),
        session(ACC, 'Accounts receivable and payable', ['Credit sales and collections', 'Aging of receivables', 'Bad debts: allowance compared with direct write-off', 'Managing payables and payment terms'])
      ],
      reading: 'Learn Accounting for Free: Chapter 10, Receivables and payables',
      practice: 'Add a contractor and record a payment to them',
      study: [
        'Calculate the discount and amount due for the six payment-terms exercises.',
        'Watch the payroll overview tutorial. In the test drive, add a contractor and record a payment to them.',
        'Read the remote work guide. Check your own setup (light, sound, background) and fix one thing.',
        'Read Chapter 10. Prepare an aging schedule and calculate the allowance for doubtful accounts.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Accounts receivable aging', 'A report grouping unpaid customer invoices by how long they have been outstanding.'),
        T('Allowance for doubtful accounts', 'An estimate of receivables that will not be collected; it reduces accounts receivable on the balance sheet.'),
        T('Bad debt expense', 'The cost of customer balances that will never be collected.'),
        T('2/10, n/30', 'A 2% discount if paid within 10 days; otherwise the full amount is due within 30 days.'),
        T('Independent contractor', 'A self-employed person paid for work who is not on the payroll.')
      ],
      quiz: [
        Q('A $1,000 invoice has terms 2/10, n/30 and is paid in 8 days. How much is paid?', ['$1,000', '$980', '$800', '$1,020'], 1, 'A 2% discount is $20, so $980 is paid.'),
        Q('An aging report groups receivables by…', ['The customer’s age', 'How long invoices have been outstanding', 'Invoice amount', 'Salesperson'], 1, 'Older balances are less likely to be collected.'),
        Q('Under the direct write-off method, writing off an uncollectible balance records…', ['Debit Bad debt expense, credit Accounts receivable', 'Debit Accounts receivable, credit Revenue', 'Debit Cash, credit Bad debt expense', 'Debit Revenue, credit Cash'], 0, 'The expense is recognised and the receivable removed.'),
        Q('Which is good virtual meeting etiquette?', ['Muting your microphone when not speaking', 'Eating on camera', 'Joining 10 minutes late', 'Taking another call at the same time'], 0, 'Muting avoids background noise for everyone else.')
      ],
      assignment: { course: 'Accounting', task: 'Receivables aging analysis', details: 'Using the customer list provided, prepare an aging schedule, estimate the allowance for doubtful accounts, and record the adjusting entry.' }
    }),

    /* ---------------- Week 11 ---------------- */
    week({
      title: 'Inventory and cost of goods sold',
      summary: 'Account for businesses that sell products: inventory systems, costing methods and gross profit. Track inventory and purchase orders in QuickBooks Online, and build emotional intelligence.',
      objectives: [
        'Compare perpetual and periodic inventory systems',
        'Calculate cost of goods sold using FIFO, LIFO and weighted average',
        'Calculate gross profit',
        'Use inventory items and purchase orders in QuickBooks Online',
        'Recognise and manage emotions and stress at work'
      ],
      sessions: [
        session(QBO, 'Inventory and purchase orders', ['Turning on inventory tracking', 'Inventory items, quantity on hand and reorder points', 'Purchase orders and converting them to bills', 'Inventory valuation reports']),
                session(SOFT, 'Emotional intelligence and managing stress', ['Recognise emotions and their effect on decisions', 'Respond thoughtfully under pressure', 'Practise empathy with colleagues and clients', 'Use healthy habits to manage stress']),
        session(ACC, 'Inventory', ['Merchandising compared with service businesses', 'Perpetual and periodic systems', 'FIFO, LIFO and weighted average', 'Cost of goods sold and gross profit'])
      ],
      reading: 'Learn Accounting for Free: Chapter 11, Inventory',
      practice: 'Create an inventory item and a purchase order',
      study: [
        'Work through the FIFO, LIFO and weighted-average example by hand.',
        'Watch the inventory tutorial. Create an inventory item and a purchase order in the test drive.',
        'Read the emotional intelligence article and write down one situation where you will respond differently.',
        'Read Chapter 11 and complete the inventory costing problems.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Inventory', 'Goods held for sale to customers.'),
        T('Cost of goods sold (COGS)', 'The cost of the inventory that was sold during the period.'),
        T('Gross profit', 'Sales revenue minus cost of goods sold.'),
        T('FIFO', 'First in, first out: the oldest costs are matched to sales first.'),
        T('Perpetual inventory system', 'Updates inventory and COGS records with every purchase and sale.')
      ],
      quiz: [
        Q('Sales are $50,000 and COGS is $30,000. Gross profit is…', ['$80,000', '$20,000', '$30,000', '$50,000'], 1, '$50,000 − $30,000 = $20,000.'),
        Q('Under FIFO, cost of goods sold uses…', ['The newest costs first', 'The oldest costs first', 'The average cost', 'The highest cost'], 1, 'First in, first out.'),
        Q('You buy 10 units at $5 and 10 units at $7. What is the weighted-average cost per unit?', ['$5', '$6', '$7', '$12'], 1, '($50 + $70) ÷ 20 units = $6.'),
        Q('In QuickBooks Online, a purchase order…', ['Changes the accounts immediately', 'Does not post to the accounts until it becomes a bill', 'Is the same as an invoice', 'Records a payment'], 1, 'Purchase orders are non-posting until converted to a bill or expense.')
      ],
      assignment: { course: 'QuickBooks', task: 'Inventory cycle in QuickBooks', details: 'Create 2 inventory items, raise a purchase order, convert it to a bill, sell some units on an invoice and run the Inventory Valuation Summary. Share screenshots or a PDF.' }
    }),

    /* ---------------- Week 12 ---------------- */
    week({
      title: 'Payroll accounting and closing periods',
      summary: 'Record payroll and other current liabilities correctly. In QuickBooks Online, use journal entries, recurring transactions and the closing date, and explore leadership as service.',
      objectives: [
        'Calculate gross and net pay',
        'Record payroll journal entries, including employer taxes',
        'Identify other current liabilities',
        'Use journal entries, recurring transactions and the closing date in QuickBooks Online',
        'Describe the habits of a servant leader'
      ],
      sessions: [
        session(QBO, 'Journal entries, recurring transactions and closing the books', ['Journal entries in QuickBooks Online', 'Recurring transaction templates', 'Setting a closing date and password', 'Using the audit log']),
                session(SOFT, 'Leadership and serving others', ['Lead through service and responsibility', 'Support shared goals without needing a formal title', 'Encourage and develop others', 'Identify one opportunity to serve or lead']),
        session(ACC, 'Payroll and current liabilities', ['Gross pay and net pay', 'Employee withholdings and employer payroll taxes', 'Recording payroll journal entries', 'Other current liabilities: sales tax payable, short-term notes'])
      ],
      reading: 'Learn Accounting for Free: Chapter 12, Payroll and current liabilities',
      practice: 'Record a journal entry and create a recurring transaction',
      study: [
        'Calculate net pay for the five employees in the payroll exercise.',
        'Watch the journal entries tutorial. Record a journal entry, create a recurring bill and set a closing date in the test drive.',
        'Read the servant leadership article and note two leadership habits you will practise.',
        'Read Chapter 12 and record the payroll journal entries for the practice company.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Gross pay', 'Total earnings before any deductions.'),
        T('Net pay', 'What the employee actually receives: gross pay minus withholdings.'),
        T('Withholding', 'An amount deducted from pay (e.g. income tax) and paid to the government for the employee.'),
        T('Payroll tax expense', 'Taxes the employer pays on top of wages.'),
        T('Closing date', 'A QuickBooks Online setting that protects transactions in closed periods from changes.')
      ],
      quiz: [
        Q('Gross pay is $2,000 and withholdings are $350. Net pay is…', ['$2,350', '$1,650', '$2,000', '$350'], 1, '$2,000 − $350 = $1,650.'),
        Q('Amounts withheld from employees’ pay, before they are sent to the government, are…', ['Expenses', 'Liabilities', 'Revenue', 'Assets'], 1, 'The business holds the money on the employee’s behalf and owes it to the government.'),
        Q('Setting a closing date in QuickBooks Online helps to…', ['Delete old transactions', 'Prevent changes to transactions in closed periods', 'Speed up reports', 'Reconcile automatically'], 1, 'It protects finished periods from accidental edits.'),
        Q('Servant leadership focuses on…', ['Giving orders', 'Helping others grow and succeed', 'Avoiding responsibility', 'Working alone'], 1, 'A servant leader puts the growth of the team first.')
      ],
      assignment: { course: 'Soft Skills', task: 'Leadership reflection', details: 'Write a 400-word reflection on a leader you admire and two leadership habits you will practise during the rest of the internship.' }
    }),

    /* ---------------- Week 13 ---------------- */
    week({
      title: 'Fixed assets, loans and the QuickBooks milestone test',
      summary: 'Account for long-term assets and loans, then sit the QuickBooks milestone test. Begin preparing for QuickBooks Online Certification Level 1, and practise presenting.',
      objectives: [
        'Decide whether a cost should be capitalised or expensed',
        'Calculate straight-line and declining-balance depreciation',
        'Split loan payments into principal and interest',
        'Pass the QuickBooks milestone test (80% or higher)',
        'Deliver a short, clear presentation'
      ],
      sessions: [
        session(QBO, 'QuickBooks milestone test and Certification Level 1 preparation', ['Milestone test overview', 'Review: sales, expenses, banking and reports', 'Certification exam format', 'Practice questions']),
                session(SOFT, 'CV, LinkedIn and interviewing', ['Identify skills and experience employers seek', 'Present experience clearly in a CV and LinkedIn profile', 'Prepare concise examples for common interview questions', 'Practise an interview response']),
        session(ACC, 'Fixed assets and long-term liabilities', ['Capitalising compared with expensing', 'Depreciation methods: straight-line and declining balance', 'Disposing of assets', 'Loans: principal and interest'])
      ],
      reading: 'Learn Accounting for Free: Chapter 13, Long-term assets and liabilities',
      practice: 'Complete the QuickBooks milestone review tasks',
      study: [
        'Review your QuickBooks notes from weeks 1–12 and list the workflows you need to practise.',
        'Work through the milestone review tasks in the test drive.',
        'Prepare a three-minute presentation on any accounting topic and record yourself giving it.',
        'Read Chapter 13 and prepare a depreciation schedule for the practice asset.',
        'Complete the QuickBooks milestone test before the deadline, then take the self-check quiz and submit the assignment.'
      ],
      terms: [
        T('Capital expenditure', 'Money spent on a long-term asset that is recorded as an asset, not an expense.'),
        T('Book value', 'Asset cost minus accumulated depreciation.'),
        T('Declining balance', 'A depreciation method that charges more in the early years of an asset’s life.'),
        T('Loan principal', 'The amount borrowed, which is repaid over time.'),
        T('Interest expense', 'The cost of borrowing money.')
      ],
      quiz: [
        Q('Equipment cost $12,000 and accumulated depreciation is $5,000. What is the book value?', ['$17,000', '$7,000', '$12,000', '$5,000'], 1, '$12,000 − $5,000 = $7,000.'),
        Q('A $1,000 loan payment includes $150 of interest. The rest…', ['Is interest expense', 'Reduces the loan liability by $850', 'Is revenue', 'Increases the loan'], 1, 'Only the principal portion ($850) reduces the loan.'),
        Q('Which cost should be capitalised (recorded as an asset)?', ['Printer paper', 'A new delivery van', 'The monthly internet bill', 'A staff lunch'], 1, 'The van will benefit the business for several years.'),
        Q('A strong presentation usually opens by…', ['Reading the slides word for word', 'Stating the purpose and what the audience will gain', 'Apologising for being nervous', 'Showing every detail'], 1, 'A clear purpose helps the audience follow the rest.')
      ],
      test: 'QuickBooks milestone test this week. It covers all QuickBooks Online sessions so far. The pass mark is 80%, and the test closes at the deadline.',
      assignment: { course: 'Accounting', task: 'Depreciation schedule', details: 'Prepare straight-line and double-declining-balance depreciation schedules for the van in the case study, and record the year 1 depreciation entry.' }
    }),

    /* ---------------- Week 14 ---------------- */
    week({
      title: 'Analysing financial statements',
      summary: 'Read financial statements like an analyst: cash flows, liquidity and profitability ratios. Use classes, locations, projects and budgets in QuickBooks Online, and get your CV and LinkedIn profile ready.',
      objectives: [
        'Classify cash flows as operating, investing or financing',
        'Calculate and interpret the current ratio, quick ratio and profit margins',
        'Explain results to a business owner in plain language',
        'Use classes, locations, projects and budgets in QuickBooks Online',
        'Update your CV and LinkedIn profile and practise interview answers'
      ],
      sessions: [
        session(QBO, 'Classes, locations, projects and budgets', ['Turning on class and location tracking', 'Projects for job costing', 'Creating a budget and running Budget vs Actuals', 'Certification Level 2 preparation']),
                session(SOFT, 'Career planning and teaching others', ['Set career goals and identify next steps', 'Find mentors and learning opportunities', 'Reinforce learning by teaching others', 'Reflect on progress and celebrate success']),
        session(ACC, 'Analysing financial statements', ['Statement of cash flows basics', 'Liquidity: current ratio and quick ratio', 'Profitability: gross margin and net margin', 'Explaining results to a business owner'])
      ],
      reading: 'Learn Accounting for Free: Chapter 14, Financial statement analysis',
      practice: 'Turn on class tracking and create a budget',
      study: [
        'Calculate the five ratios for the practice company and write two sentences explaining each one.',
        'Watch the classes and budgets tutorial. Turn on class tracking and create a budget in the test drive.',
        'Update your CV and LinkedIn profile using Wednesday’s checklist.',
        'Read Chapter 14 and classify the 12 cash flow items.',
        'Take the self-check quiz and submit this week’s assignment.'
      ],
      terms: [
        T('Current ratio', 'Current assets ÷ current liabilities; measures the ability to pay short-term debts.'),
        T('Gross margin', 'Gross profit ÷ sales, shown as a percentage.'),
        T('Net profit margin', 'Net income ÷ revenue, shown as a percentage.'),
        T('Operating activities', 'Cash flows from the main day-to-day business, such as collecting from customers and paying suppliers.'),
        T('Class (QuickBooks Online)', 'A tag used to track income and expenses by department, programme or business line.')
      ],
      quiz: [
        Q('Current assets are $30,000 and current liabilities are $15,000. The current ratio is…', ['0.5', '2.0', '15,000', '45,000'], 1, '$30,000 ÷ $15,000 = 2.0.'),
        Q('Buying equipment for cash appears in the statement of cash flows under…', ['Operating activities', 'Investing activities', 'Financing activities', 'It does not appear'], 1, 'Buying and selling long-term assets are investing activities.'),
        Q('Net income is $10,000 and revenue is $50,000. The net profit margin is…', ['5%', '20%', '50%', '500%'], 1, '$10,000 ÷ $50,000 = 20%.'),
        Q('A good answer to "Tell me about yourself" in an interview…', ['Covers your whole life story', 'Briefly links your background and skills to the role', 'Talks only about hobbies', 'Is one word'], 1, 'Keep it short and relevant to the job.')
      ],
      assignment: { course: 'QuickBooks', task: 'Budget and class tracking', details: 'Turn on class tracking in the test drive, assign classes to 5 transactions, create a budget and run Budget vs Actuals. Share a PDF of the report.' }
    }),

    /* ---------------- Week 15 ---------------- */
    week({
      title: 'Month-end close, review and next steps',
      summary: 'Bring everything together with a month-end close checklist and a full course review. Plan your certification exams and your career, and learn by teaching others.',
      objectives: [
        'Follow a month-end close checklist',
        'Review the full accounting cycle',
        'Recognise common QuickBooks Online clean-up issues',
        'Plan your certification exams and next career steps',
        'Teach one concept to another person'
      ],
      sessions: [
        session(QBO, 'Clean-up, review and certification plan', ['Common file clean-up issues', 'Review of the key workflows', 'Booking your certification exam', 'Using BookSmartsPro after the programme']),
                session(SOFT, 'Presentation Skills and Share Success', ['Plan a short presentation for a clear audience and purpose', 'Organise key learning into a concise story', 'Practise voice, pace and confident delivery', 'Share internship successes and one lesson learned']),
        session(ACC, 'Month-end close and course review', ['Month-end close checklist', 'Review of the accounting cycle', 'Ethics and professional standards recap', 'Course wrap-up'])
      ],
      reading: 'Month-end close checklist (one page)',
      practice: 'Do a full month-end close in the test drive',
      study: [
        'Go through the month-end close checklist and tick off each step for the practice company.',
        'Do a full month-end close in the test drive: reconcile, review, run reports and set the closing date.',
        'Teach one accounting concept to a friend or family member and note what they found confusing.',
        'Draft your six-month career and certification plan.',
        'Take the self-check quiz and submit your final reflection.'
      ],
      terms: [
        T('Month-end close', 'The set of steps to finalise a month’s books: reconcile, adjust, review and report.'),
        T('Clean-up engagement', 'Work to correct a client’s messy or out-of-date books.'),
        T('Continuing education', 'Ongoing learning to keep skills and certifications current.'),
        T('Mentor', 'An experienced professional who guides your growth.'),
        T('Certification', 'A credential showing you have passed an exam proving your skills, such as QuickBooks Online Certification.')
      ],
      quiz: [
        Q('Which is usually part of a month-end close?', ['Reconciling bank and credit card accounts', 'Deleting last month’s invoices', 'Changing the fiscal year', 'Removing all vendors'], 0, 'Reconciling is a core month-end step.'),
        Q('Put these in order: (1) journalise, (2) trial balance, (3) post to the ledger, (4) financial statements.', ['1, 2, 3, 4', '1, 3, 2, 4', '3, 1, 2, 4', '2, 1, 3, 4'], 1, 'Journalise, post, prepare a trial balance, then prepare statements.'),
        Q('An unadjusted trial balance is prepared…', ['Before adjusting entries', 'After closing entries', 'Instead of the ledger', 'Only by auditors'], 0, 'It is the starting point for adjustments.'),
        Q('Teaching a concept to someone else helps you because…', ['It shows where your understanding has gaps', 'It takes less time than studying', 'It replaces practice', 'It avoids feedback'], 0, 'Explaining reveals what you do not yet fully understand.')
      ],
      assignment: { course: 'Soft Skills', task: 'Final reflection and career plan', details: 'Write a 500-word reflection on what you learned in the internship, and attach your six-month career and certification plan.' }
    })
  ];
})();
