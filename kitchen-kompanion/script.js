// Tab Switching
function displayTab(tabName, tabButton) {
  const tabcontents = document.getElementsByClassName("tabcontent");
  for (let i = 0; i < tabcontents.length; i++) {
    tabcontents[i].style.display = "none";
  }

  const activeContent = document.getElementById(tabName);
  if (activeContent) {
    // Inventory relies on flex layout for table sizing
    activeContent.style.display = (tabName === "inventory") ? "flex" : "block";
  }

  const tablinks = document.getElementsByClassName("tablink");
  for (let i = 0; i < tablinks.length; i++) {
    tablinks[i].classList.remove("active");
  }

  if (tabButton) {
    tabButton.classList.add("active");
  }
}

// Ensure default tab opens on initial cold-start
const defaultTabBtn = document.getElementById("defaultOpen");
if (defaultTabBtn) {
  defaultTabBtn.click();
}

// --- Tab 1: Inventory Filtering & Search ---
const TODAY = new Date("2026-11-04");
let inventory = structuredClone(INVENTORY);
let activeLocation = "all";
const locationAbbreviations = {
  Fridge: "Frg",
  Cabinet: "Cab",
  Freezer: "Fzr"
};

function filterLocation(loc, btnElement) {
  activeLocation = loc;

  const subtabs = document.querySelectorAll(".subtab-btn");
  subtabs.forEach((btn) => btn.classList.remove("active"));
  btnElement.classList.add("active");

  applyInventoryFilters();
}

function filterInventory() {
  applyInventoryFilters();
}

function clearInventory() {
  inventory = [];
  renderInventory();
}

function applyInventoryFilters() {
  const query = document.getElementById("invSearch").value.toLowerCase().trim();
  const rows = document.querySelectorAll("#inventoryList tr");

  rows.forEach((row) => {
    const rowLoc = row.getAttribute("data-location");
    const itemName = row.children[0].textContent.toLowerCase();

    const matchesLoc = (activeLocation === "all" || rowLoc === activeLocation);
    const matchesSearch = itemName.includes(query);

    if (matchesLoc && matchesSearch) {
      row.style.display = "";
    } else {
      row.style.display = "none";
    }
  });
}

function renderInventory() {
  const tbody = document.getElementById("inventoryList");
  tbody.replaceChildren();

  inventory.forEach((inventoryItem) => {
    const row = document.createElement("tr");
    row.tabIndex = 0;
    row.setAttribute("aria-label", `Edit ${inventoryItem.name}`);
    row.addEventListener("click", (event) => {
      if (!event.target.closest("button")) {
        showInventoryEditModal(inventoryItem);
      }
    });
    row.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && !event.target.closest("button")) {
        event.preventDefault();
        showInventoryEditModal(inventoryItem);
      }
    });
    row.dataset.location = inventoryItem.location;
    row.dataset.inventoryId = inventoryItem.id;

    const nameCell = document.createElement("td");
    nameCell.textContent = inventoryItem.name;
    const locationCell = document.createElement("td");
    locationCell.textContent = locationAbbreviations[inventoryItem.location] || inventoryItem.location;
    const expirationCell = document.createElement("td");
    expirationCell.textContent = formatExpiration(inventoryItem.expires);
    const expires = parseStoredDate(inventoryItem.expires);
    const daysUntilExpiration = Math.ceil((expires - TODAY) / 86400000);
    if (expires < TODAY) {
      expirationCell.className = "expired";
    } else if (daysUntilExpiration <= 3) {
      expirationCell.className = "exp-soon";
    }
    const quantityCell = document.createElement("td");
    quantityCell.append(createQuantityStepper(
      inventoryItem.qty,
      inventoryItem.unit,
      UNIT_STEPS[inventoryItem.unit] ?? 1,
      0,
      (quantity) => {
        inventoryItem.qty = quantity;
        renderInventory();
        applyInventoryFilters();
        updateShoppingInventoryStatuses();
      },
      () => showInventoryZeroAction(inventoryItem)
    ));

    row.append(nameCell, locationCell, expirationCell, quantityCell);
    tbody.append(row);
  });
}

function showInventoryEditModal(inventoryItem) {
  if (document.getElementById("inventoryEditModal")) {
    return;
  }

  const modal = document.createElement("div");
  modal.id = "inventoryEditModal";
  modal.className = "inventory-edit-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "inventoryEditModalTitle");

  const panel = document.createElement("form");
  panel.className = "inventory-edit-modal-panel";
  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(panel);
    const name = formData.get("name").trim();
    const quantity = Number(formData.get("quantity"));
    const expires = normalizeDateInput(formData.get("expires"));
    const error = panel.querySelector(".inventory-edit-error");

    if (!name || !Number.isFinite(quantity) || quantity < 0 || !expires) {
      error.textContent = "Enter a name, valid non-negative quantity, and date in MM/DD/YYYY format.";
      return;
    }

    inventoryItem.name = name;
    inventoryItem.location = formData.get("location");
    inventoryItem.qty = quantity;
    inventoryItem.unit = formData.get("unit");
    inventoryItem.category = formData.get("category");
    inventoryItem.expires = expires;
    modal.remove();
    renderInventory();
    applyInventoryFilters();
    updateShoppingInventoryStatuses();
  });

  const title = document.createElement("h3");
  title.id = "inventoryEditModalTitle";
  title.textContent = `Edit ${inventoryItem.name}`;

  const nameField = ["name", "Item name", "text", inventoryItem.name];
  const [name, nameLabel, nameType, nameValue] = nameField;
  const nameLabelElement = document.createElement("label");
  nameLabelElement.textContent = nameLabel;
  const nameInput = document.createElement("input");
  nameInput.name = name;
  nameInput.type = nameType;
  nameInput.value = nameValue;
  nameInput.required = true;
  nameLabelElement.append(nameInput);
  panel.append(nameLabelElement);

  const unitLabelElement = document.createElement("label");
  unitLabelElement.textContent = "Unit";
  const unitSelect = document.createElement("select");
  unitSelect.name = "unit";
  unitSelect.required = true;
  ["count", "slices", "oz", "lb", "gal", "cup", "can", "box", "bottle", "bag", "clove", "tbsp", "tsp"]
    .forEach((unit) => {
      const option = document.createElement("option");
      option.value = unit;
      option.textContent = unitLabel(unit);
      option.selected = unit === inventoryItem.unit;
      unitSelect.append(option);
    });
  unitLabelElement.append(unitSelect);
  panel.append(unitLabelElement);

  const fields = [
    ["quantity", "Quantity", "number", inventoryItem.qty]
  ];
  fields.forEach(([fieldName, labelText, type, value]) => {
    const label = document.createElement("label");
    label.textContent = labelText;
    if (fieldName === "quantity") {
      label.append(createModalQuantityControl("quantity", value, 0, UNIT_STEPS[unitSelect.value] ?? 1, () =>
        UNIT_STEPS[unitSelect.value] ?? 1
      ));
    } else {
      const input = document.createElement("input");
      input.name = fieldName;
      input.type = type;
      input.value = value;
      input.required = true;
      input.min = "0.01";
      input.step = "0.01";
      label.append(input);
    }
    panel.append(label);
  });

  const selectFields = [
    ["location", "Location", ["Fridge", "Cabinet", "Freezer"], inventoryItem.location],
    ["category", "Category", ["Produce", "Dairy", "Meat", "Bakery", "Pantry", "Other"], inventoryItem.category]
  ];
  selectFields.forEach(([name, labelText, options, selected]) => {
    const label = document.createElement("label");
    label.textContent = labelText;
    const select = document.createElement("select");
    select.name = name;
    select.required = true;
    options.forEach((optionValue) => {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = unitLabel(optionValue);
      option.selected = optionValue === selected;
      select.append(option);
    });
    label.append(select);
    panel.append(label);
  });

  const expirationLabel = document.createElement("label");
  expirationLabel.textContent = "Expiration date";
  const expirationInput = document.createElement("input");
  expirationInput.name = "expires";
  expirationInput.type = "text";
  expirationInput.value = formatDateInput(inventoryItem.expires);
  expirationInput.placeholder = "MM/DD/YYYY";
  expirationInput.inputMode = "numeric";
  expirationInput.required = true;
  expirationLabel.append(expirationInput);
  panel.append(expirationLabel);

  const error = document.createElement("p");
  error.className = "inventory-edit-error";
  error.setAttribute("role", "alert");
  panel.append(error);

  const actions = document.createElement("div");
  actions.className = "inventory-edit-modal-actions";
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());
  const saveButton = document.createElement("button");
  saveButton.type = "submit";
  saveButton.className = "btn-add";
  saveButton.textContent = "Save changes";
  actions.append(cancelButton, saveButton);
  panel.prepend(title);
  panel.append(actions);
  modal.append(panel);
  document.querySelector(".device").append(modal);
  panel.querySelector('[name="name"]').focus();
}

function formatQuantity(quantity) {
  return Number(quantity.toFixed(2)).toString();
}

function unitLabel(unit) {
  return unit === "count" ? "unit" : unit;
}

function formatExpiration(dateString) {
  const [year, month, day] = dateString.split("-");
  return `${month}/${day}`;
}

function parseStoredDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDateInput(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return `${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}/${year}`;
}

function normalizeDateInput(value) {
  if (typeof value !== "string") {
    return null;
  }
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) {
    return null;
  }
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function updateShoppingInventoryStatus(item) {
  const name = item.querySelector(".shopping-item-info strong").textContent;
  const status = item.querySelector(".shopping-inventory-status");
  if (!status) {
    return;
  }
  const inventoryItem = inventory.find((candidate) =>
    normalizedName(candidate.name) === normalizedName(name) &&
    candidate.unit === item.dataset.unit &&
    candidate.qty > 0
  );

  if (inventoryItem) {
    status.textContent = `In inventory: ${formatQuantity(inventoryItem.qty)} ${unitLabel(inventoryItem.unit)}`;
    status.className = "shopping-inventory-status in-inventory";
  } else {
    status.textContent = "Not in inventory";
    status.className = "shopping-inventory-status not-in-inventory";
  }
}

function updateShoppingInventoryStatuses() {
  document.querySelectorAll("#shoppingList .shopping-item").forEach(updateShoppingInventoryStatus);
}

function createModalQuantityControl(name, value, minimum, step, getStep) {
  const control = document.createElement("div");
  control.className = "modal-quantity-control";

  const decrement = document.createElement("button");
  decrement.type = "button";
  decrement.className = "quantity-step";
  decrement.textContent = "−";
  decrement.setAttribute("aria-label", `Decrease ${name}`);

  const input = document.createElement("input");
  input.name = name;
  input.type = "number";
  input.value = value;
  input.min = String(minimum);
  input.step = String(step);
  input.required = true;

  const increment = document.createElement("button");
  increment.type = "button";
  increment.className = "quantity-step";
  increment.textContent = "+";
  increment.setAttribute("aria-label", `Increase ${name}`);

  decrement.addEventListener("click", () => {
    const current = Number(input.value) || minimum;
    const incrementBy = getStep ? Number(getStep()) || step : step;
    input.value = Number(Math.max(minimum, current - incrementBy).toFixed(2)).toString();
  });
  increment.addEventListener("click", () => {
    const current = Number(input.value) || minimum;
    const incrementBy = getStep ? Number(getStep()) || step : step;
    input.value = Number((current + incrementBy).toFixed(2)).toString();
  });

  control.append(decrement, input, increment);
  return control;
}

function createQuantityStepper(quantity, unit, step, minimum, onChange, onAtMinimum) {
  const stepper = document.createElement("div");
  stepper.className = "quantity-stepper";

  const decrement = document.createElement("button");
  decrement.type = "button";
  decrement.className = "quantity-step";
  decrement.textContent = "−";
  decrement.setAttribute("aria-label", "Decrease quantity");
  decrement.addEventListener("click", () => {
    const nextQuantity = Number(Math.max(minimum, quantity - step).toFixed(2));
    onChange(nextQuantity);
    if (nextQuantity === minimum && onAtMinimum) {
      onAtMinimum();
    }
  });

  const value = document.createElement("span");
  value.className = "quantity-value";
  value.textContent = `${formatQuantity(quantity)} ${unitLabel(unit)}`;
  if (quantity === 0) {
    value.classList.add("zero-quantity");
  }

  const increment = document.createElement("button");
  increment.type = "button";
  increment.className = "quantity-step";
  increment.textContent = "+";
  increment.setAttribute("aria-label", "Increase quantity");
  increment.addEventListener("click", () => onChange(Number((quantity + step).toFixed(2))));

  stepper.append(value, decrement, increment);
  return stepper;
}

function showInventoryZeroAction(inventoryItem) {
  if (document.getElementById("inventoryZeroModal")) {
    return;
  }

  const modal = document.createElement("div");
  modal.id = "inventoryZeroModal";
  modal.className = "inventory-zero-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "inventoryZeroModalTitle");

  const panel = document.createElement("div");
  panel.className = "inventory-zero-modal-panel";
  const title = document.createElement("h3");
  title.id = "inventoryZeroModalTitle";
  title.textContent = `${inventoryItem.name} is out of stock`;
  const message = document.createElement("span");
  message.textContent = "What would you like to do?";
  message.className = "inventory-zero-modal-message";

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => {
    inventory = inventory.filter((item) => item.id !== inventoryItem.id);
    modal.remove();
    renderInventory();
    applyInventoryFilters();
  });

  const shoppingButton = document.createElement("button");
  shoppingButton.type = "button";
  shoppingButton.textContent = "Add to shopping";
  shoppingButton.addEventListener("click", () => {
    addInventoryItemToShopping(inventoryItem);
    modal.remove();
  });

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());

  const actions = document.createElement("div");
  actions.className = "inventory-zero-modal-actions";
  actions.append(removeButton, shoppingButton, cancelButton);
  panel.append(title, message, actions);
  modal.append(panel);
  document.querySelector(".device").append(modal);
  cancelButton.focus();
}

function addInventoryItemToShopping(inventoryItem) {
  const existing = Array.from(document.querySelectorAll("#shoppingList .shopping-item"))
    .find((item) =>
      normalizedName(item.querySelector(".shopping-item-info strong").textContent) ===
      normalizedName(inventoryItem.name)
    );

  if (existing) {
    const quantity = Number(existing.dataset.qty) + 1;
    existing.dataset.qty = quantity;
    const unit = existing.dataset.unit;
    const step = UNIT_STEPS[unit] ?? 1;
    existing.querySelector(".quantity-stepper").replaceWith(
      createShoppingStepper(existing, quantity, unit, step)
    );
  } else {
    document.getElementById("shoppingList").prepend(
      createShoppingItem(inventoryItem.name, 1, inventoryItem.unit, "Inventory")
    );
  }
  updateShoppingProgress();
  applyShoppingFilter();
}

// --- Tab 1: Add Inventory Item Modal ---
function showInventoryAddModal() {
  if (document.getElementById("inventoryAddModal")) {
    return;
  }

  const modal = document.createElement("div");
  modal.id = "inventoryAddModal";
  modal.className = "inventory-edit-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "inventoryAddTitle");

  const panel = document.createElement("form");
  panel.className = "inventory-edit-modal-panel";

  const title = document.createElement("h3");
  title.id = "inventoryAddTitle";
  title.textContent = "Add inventory item";
  panel.append(title);

  function addField(name, labelText, input) {
    const label = document.createElement("label");
    label.textContent = labelText;
    input.name = name;
    label.append(input);
    panel.append(label);
  }

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.placeholder = "Item name";
  nameInput.required = true;
  addField("name", "Item name", nameInput);

  const unitSelect = document.createElement("select");
  ["count", "slices", "oz", "lb", "gal", "cup", "can", "box", "bottle", "bag", "clove", "tbsp", "tsp"]
    .forEach((unit) => {
      const option = document.createElement("option");
      option.value = unit;
      option.textContent = unitLabel(unit);
      unitSelect.append(option);
    });
  addField("unit", "Unit", unitSelect);

  const quantityControl = createModalQuantityControl("quantity", 1, 0, 1, () =>
    UNIT_STEPS[unitSelect.value] ?? 1
  );
  addField("quantity", "Quantity", quantityControl);
  const qtyInput = quantityControl.querySelector("input");

  const locSelect = document.createElement("select");
  ["Fridge", "Cabinet", "Freezer"].forEach((location) => {
    const option = document.createElement("option");
    option.value = location;
    option.textContent = location;
    locSelect.append(option);
  });
  addField("location", "Location", locSelect);

  const categorySelect = document.createElement("select");
  ["Produce", "Dairy", "Meat", "Bakery", "Pantry", "Other"]
    .forEach((category) => {
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      categorySelect.append(option);
    });
  addField("category", "Category", categorySelect);

  const expirationInput = document.createElement("input");
  expirationInput.type = "text";
  expirationInput.value = "11/12/2026";
  expirationInput.placeholder = "MM/DD/YYYY";
  expirationInput.inputMode = "numeric";
  expirationInput.required = true;
  addField("expires", "Expiration date", expirationInput);

  const error = document.createElement("p");
  error.className = "inventory-edit-error";
  error.setAttribute("role", "alert");
  panel.append(error);

  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    const expires = normalizeDateInput(expirationInput.value);
    const quantity = Number(qtyInput.value);
    if (!nameInput.value.trim() || !Number.isFinite(quantity) || quantity < 0 || !expires) {
      error.textContent = "Enter a name, valid non-negative quantity, and date in MM/DD/YYYY format.";
      expirationInput.focus();
      return;
    }

    inventory.unshift({
      id: `inventory-${Date.now()}`,
      name: nameInput.value.trim(),
      qty: quantity,
      unit: unitSelect.value,
      location: locSelect.value,
      category: categorySelect.value,
      expires
    });
    modal.remove();
    renderInventory();
    applyInventoryFilters();
    updateShoppingInventoryStatuses();
  });

  const actions = document.createElement("div");
  actions.className = "inventory-edit-modal-actions";
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());
  const addButton = document.createElement("button");
  addButton.type = "submit";
  addButton.className = "btn-add";
  addButton.textContent = "Add item";
  actions.append(cancelButton, addButton);
  panel.append(actions);

  modal.append(panel);
  document.querySelector(".device").append(modal);
  nameInput.focus();
}

renderInventory();














// --- Tab 2: Independent Shopping List ---
let activeShoppingFilter = "all";

function updateShoppingProgress() {
  const items = document.querySelectorAll("#shoppingList .shopping-item");
  const purchased = document.querySelectorAll(
    '#shoppingList .shopping-item[data-status="purchased"]'
  );

  document.getElementById("shoppingProgress").textContent =
    `${purchased.length} of ${items.length} items in cart`;
}

function filterShoppingList(status, button) {
  activeShoppingFilter = status;

  document.querySelectorAll(".shopping-filter").forEach((filterButton) => {
    filterButton.classList.remove("active");
  });
  button.classList.add("active");

  applyShoppingFilter();
}

function applyShoppingFilter() {
  document.querySelectorAll("#shoppingList .shopping-item").forEach((item) => {
    const matches =
      activeShoppingFilter === "all" ||
      item.getAttribute("data-status") === activeShoppingFilter;
    item.style.display = matches ? "flex" : "none";
  });
}

function toggleShoppingItem(checkbox) {
  const item = checkbox.closest(".shopping-item");
  const status = checkbox.checked ? "purchased" : "needed";

  item.setAttribute("data-status", status);
  item.classList.toggle("purchased", checkbox.checked);
  updateShoppingProgress();
  applyShoppingFilter();
}

function removeShoppingItem(button) {
  const item = button.closest(".shopping-item");
  const name = item.querySelector(".shopping-item-info strong").textContent;

  if (document.getElementById("shoppingRemoveModal")) {
    return;
  }

  const modal = document.createElement("div");
  modal.id = "shoppingRemoveModal";
  modal.className = "inventory-zero-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "shoppingRemoveModalTitle");

  const panel = document.createElement("div");
  panel.className = "inventory-zero-modal-panel";

  const title = document.createElement("h3");
  title.id = "shoppingRemoveModalTitle";
  title.textContent = `Remove ${name}?`;

  const message = document.createElement("span");
  message.textContent = "This item will be removed from the shopping list.";
  message.className = "inventory-zero-modal-message";

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => {
    item.remove();
    modal.remove();
    updateShoppingProgress();
  });

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());

  const actions = document.createElement("div");
  actions.className = "inventory-zero-modal-actions";
  actions.append(removeButton, cancelButton);
  panel.append(title, message, actions);
  modal.append(panel);
  document.querySelector(".device").append(modal);
  cancelButton.focus();
}

function showShoppingReceipt() {
  if (document.getElementById("shoppingReceiptModal")) {
    return;
  }

  const purchasedItems = Array.from(
    document.querySelectorAll('#shoppingList .shopping-item[data-status="purchased"]')
  ).map((item) => ({
    element: item,
    name: item.querySelector(".shopping-item-info strong").textContent.trim(),
    quantity: Number(item.dataset.qty),
    unit: item.dataset.unit
  }));

  if (!purchasedItems.length) {
    showSavedListMessage("Mark purchased items before finishing shopping.", true);
    return;
  }

  const modal = document.createElement("div");
  modal.id = "shoppingReceiptModal";
  modal.className = "shopping-receipt-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "shoppingReceiptTitle");

  const panel = document.createElement("form");
  panel.className = "shopping-receipt-panel";
  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    const receiptRows = Array.from(panel.querySelectorAll(".receipt-item"));
    const invalidRow = receiptRows.find((row) => {
      const input = row.querySelector("[name='expires']");
      const normalizedDate = normalizeDateInput(input.value);
      if (normalizedDate) {
        input.dataset.normalizedDate = normalizedDate;
      }
      return !row.querySelector("[name='location']").value || !normalizedDate;
    });
    if (invalidRow) {
      invalidRow.querySelector("[name='expires']").focus();
      return;
    }

    purchasedItems.forEach((purchasedItem, index) => {
      const row = receiptRows[index];
      const location = row.querySelector("[name='location']").value;
      const expires = row.querySelector("[name='expires']").dataset.normalizedDate;
      const existing = inventory.find((inventoryItem) =>
        normalizedName(inventoryItem.name) === normalizedName(purchasedItem.name) &&
        inventoryItem.unit === purchasedItem.unit
      );

      if (existing) {
        existing.qty = Number((existing.qty + purchasedItem.quantity).toFixed(2));
        existing.location = location;
        existing.expires = expires;
      } else {
        inventory.unshift({
          id: `inventory-${Date.now()}-${index}`,
          name: purchasedItem.name,
          qty: purchasedItem.quantity,
          unit: purchasedItem.unit,
          location,
          category: "Other",
          expires
        });
      }
      purchasedItem.element.remove();
    });

    modal.remove();
    renderInventory();
    applyInventoryFilters();
    updateShoppingInventoryStatuses();
    updateShoppingProgress();
  });

  const title = document.createElement("h3");
  title.id = "shoppingReceiptTitle";
  title.textContent = "Shopping receipt";
  const intro = document.createElement("p");
  intro.textContent = "Choose where each purchased item goes and its expiration date.";
  panel.append(title, intro);

  purchasedItems.forEach((purchasedItem) => {
    const row = document.createElement("div");
    row.className = "receipt-item";
    const itemHeading = document.createElement("strong");
    itemHeading.textContent =
      `${purchasedItem.name} — ${formatQuantity(purchasedItem.quantity)} ${unitLabel(purchasedItem.unit)}`;
    row.append(itemHeading);

    const locationLabel = document.createElement("label");
    locationLabel.textContent = "Location";
    const locationSelect = document.createElement("select");
    locationSelect.name = "location";
    ["Fridge", "Cabinet", "Freezer"].forEach((location) => {
      const option = document.createElement("option");
      option.value = location;
      option.textContent = location;
      locationSelect.append(option);
    });
    locationLabel.append(locationSelect);

    const expiresLabel = document.createElement("label");
    expiresLabel.textContent = "Expiration date";
    const expiresInput = document.createElement("input");
    expiresInput.name = "expires";
    expiresInput.type = "text";
    expiresInput.value = "11/12/2026";
    expiresInput.placeholder = "MM/DD/YYYY";
    expiresInput.inputMode = "numeric";
    expiresInput.required = true;
    expiresLabel.append(expiresInput);
    row.append(locationLabel, expiresLabel);
    panel.append(row);
  });

  const actions = document.createElement("div");
  actions.className = "shopping-receipt-actions";
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());
  const finishButton = document.createElement("button");
  finishButton.type = "submit";
  finishButton.className = "btn-add";
  finishButton.textContent = "Add to inventory";
  actions.append(cancelButton, finishButton);
  panel.append(actions);
  modal.append(panel);
  document.querySelector(".device").append(modal);
  cancelButton.focus();
}

function showShoppingAddModal() {
  if (document.getElementById("shoppingAddModal")) {
    return;
  }

  const modal = document.createElement("div");
  modal.id = "shoppingAddModal";
  modal.className = "add-recipe-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "shoppingAddTitle");

  const panel = document.createElement("form");
  panel.className = "add-recipe-panel";

  const title = document.createElement("h3");
  title.id = "shoppingAddTitle";
  title.textContent = "Add shopping item";
  panel.append(title);

  function addField(name, labelText, input) {
    const label = document.createElement("label");
    label.textContent = labelText;
    input.name = name;
    label.append(input);
    panel.append(label);
  }

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.placeholder = "Item name";
  nameInput.required = true;
  addField("name", "Item name", nameInput);

  let unitSelect;
  const quantityControl = createModalQuantityControl("quantity", 1, 1, 0.25, () =>
    unitSelect?.value === "gal" ? 0.25 : unitSelect?.value === "lb" ? 0.5 : 1
  );
  addField("quantity", "Quantity", quantityControl);
  const quantityInput = quantityControl.querySelector("input");

  unitSelect = document.createElement("select");
  ["count", "slices", "oz", "lb", "gal", "cup", "can", "box", "bottle", "bag", "clove", "tbsp", "tsp"]
    .forEach((unit) => {
      const option = document.createElement("option");
      option.value = unit;
      option.textContent = unitLabel(unit);
      unitSelect.append(option);
    });
  addField("unit", "Unit", unitSelect);

  const categorySelect = document.createElement("select");
  ["Produce", "Dairy", "Meat", "Bakery", "Pantry", "Other"].forEach((category) => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categorySelect.append(option);
  });
  addField("category", "Category", categorySelect);

  const error = document.createElement("p");
  error.className = "add-recipe-error";
  error.setAttribute("role", "alert");
  panel.append(error);

  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const quantity = Number(quantityInput.value);
    if (!name || !Number.isFinite(quantity) || quantity < 1) {
      error.textContent = "Enter an item name and quantity of at least 1.";
      nameInput.focus();
      return;
    }

    const item = createShoppingItem(name, quantity, unitSelect.value, categorySelect.value);
    document.getElementById("shoppingList").prepend(item);
    modal.remove();
    updateShoppingProgress();
    applyShoppingFilter();
  });

  const actions = document.createElement("div");
  actions.className = "add-recipe-actions";
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());
  const addButton = document.createElement("button");
  addButton.type = "submit";
  addButton.className = "btn-add";
  addButton.textContent = "Add item";
  actions.append(cancelButton, addButton);
  panel.append(actions);

  modal.append(panel);
  document.querySelector(".device").append(modal);
  nameInput.focus();
}

function createShoppingItem(name, quantity, unit, category) {
  const item = document.createElement("div");
  item.className = "shopping-item";
  item.setAttribute("data-status", "needed");
  item.dataset.qty = quantity;
  item.dataset.unit = unit;

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.addEventListener("change", () => toggleShoppingItem(checkbox));

  const info = document.createElement("div");
  info.className = "shopping-item-info";

  const itemName = document.createElement("strong");
  itemName.textContent = name;

  const inventoryStatus = document.createElement("span");
  inventoryStatus.className = "shopping-inventory-status";

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "shopping-remove";
  removeButton.textContent = "×";
  removeButton.setAttribute("aria-label", `Remove ${name}`);
  removeButton.addEventListener("click", () => removeShoppingItem(removeButton));

  info.append(itemName, inventoryStatus);
  const step = UNIT_STEPS[unit] ?? 1;
  const stepper = createShoppingStepper(item, quantity, unit, step);
  item.append(checkbox, info, stepper, removeButton);
  updateShoppingInventoryStatus(item);
  return item;
}

function createShoppingStepper(item, quantity, unit, step) {
  return createQuantityStepper(quantity, unit, step, 1, (nextQuantity) => {
    item.dataset.qty = nextQuantity;
    item.querySelector(".quantity-stepper").replaceWith(
      createShoppingStepper(item, nextQuantity, unit, step)
    );
  });
}

let recipes = structuredClone(RECIPES);
const savedListsKey = "kk_savedLists_v2";
const defaultSavedLists = [
  {
    name: "Basics",
    type: "general",
    items: [
      { name: "Milk", qty: 1, unit: "gal" },
      { name: "Eggs", qty: 12, unit: "count" },
      { name: "Bread", qty: 14, unit: "slices" },
      { name: "Butter", qty: 1, unit: "lb" },
      { name: "Bananas", qty: 6, unit: "count" },
      { name: "Rice", qty: 2, unit: "lb" }
    ]
  },
  ...recipes.map((recipe) => ({
    name: recipe.name,
    type: "recipe",
    items: recipe.ingredients.map((ingredient) => ({ ...ingredient }))
  }))
];

function getSavedLists() {
  const stored = localStorage.getItem(savedListsKey);
  if (!stored || !stored.trim()) {
    localStorage.setItem(savedListsKey, JSON.stringify(defaultSavedLists));
    return structuredClone(defaultSavedLists);
  }

  try {
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) {
      return structuredClone(defaultSavedLists);
    }

    const defaultRecipeLists = new Map(
      defaultSavedLists
        .filter((list) => list.type === "recipe")
        .map((list) => [list.name.toLowerCase(), list])
    );
    const savedNames = new Set(parsed.map((list) => list.name.toLowerCase()));
    let recipeListsChanged = false;
    const updatedLists = parsed.map((list) => {
      const defaultRecipe = defaultRecipeLists.get(list.name.toLowerCase());
      if (defaultRecipe && list.type === "recipe") {
        recipeListsChanged = true;
        return structuredClone(defaultRecipe);
      }
      return list;
    });
    let missingRecipeList = false;
    defaultSavedLists.forEach((list) => {
      if (list.type === "recipe" && !savedNames.has(list.name.toLowerCase())) {
        updatedLists.push(structuredClone(list));
        missingRecipeList = true;
      }
    });
    if (recipeListsChanged || missingRecipeList) {
      localStorage.setItem(savedListsKey, JSON.stringify(updatedLists));
      return updatedLists;
    }

    return parsed;
  } catch (error) {
    console.error("Saved shopping lists could not be read.", error);
    return structuredClone(defaultSavedLists);
  }
}

function saveSavedLists(lists) {
  localStorage.setItem(savedListsKey, JSON.stringify(lists));
}

function renderSavedListOptions(selectedName) {
  const select = document.getElementById("savedListSelect");
  const lists = getSavedLists();
  select.innerHTML = "";

  const emptyOption = document.createElement("option");
  emptyOption.value = "";
  emptyOption.textContent = "";
  select.append(emptyOption);

  const recipeGroup = document.createElement("optgroup");
  recipeGroup.label = "Recipe lists";
  const generalGroup = document.createElement("optgroup");
  generalGroup.label = "My lists";

  lists.forEach((list) => {
    const option = document.createElement("option");
    option.value = list.name;
    option.textContent = list.name;
    (list.type === "recipe" ? recipeGroup : generalGroup).append(option);
  });

  if (recipeGroup.children.length) select.append(recipeGroup);
  if (generalGroup.children.length) select.append(generalGroup);
  if (selectedName) select.value = selectedName;
}

function showSavedListMessage(message, isError = false) {
  const messageElement = document.getElementById("savedListMessage");
  messageElement.textContent = message;
  messageElement.classList.toggle("error", isError);
}

function clearSavedListAction() {
  const action = document.getElementById("savedListAction");
  action.hidden = true;
  action.replaceChildren();
}

function showSaveShoppingListForm() {
  clearSavedListAction();
  showSavedListMessage("");
  const action = document.getElementById("savedListAction");
  action.hidden = false;

  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "List name";
  input.setAttribute("aria-label", "New saved list name");

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.textContent = "Save";
  saveButton.addEventListener("click", () => saveCurrentShoppingList(input.value));

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", clearSavedListAction);

  action.append(input, saveButton, cancelButton);
  input.focus();
}

function saveCurrentShoppingList(listName) {
  const name = listName.trim();
  const lists = getSavedLists();
  if (!name) {
    showSavedListMessage("Enter a name for the saved list.", true);
    return;
  }
  if (lists.some((list) => list.name.toLowerCase() === name.toLowerCase())) {
    showSavedListMessage("A saved list with that name already exists.", true);
    return;
  }

  lists.push({ name, type: "general", items: getCurrentShoppingItems() });
  saveSavedLists(lists);
  renderSavedListOptions(name);
  clearSavedListAction();
  showSavedListMessage(`Saved "${name}".`);
}

function getCurrentShoppingItems() {
  return Array.from(document.querySelectorAll("#shoppingList .shopping-item")).map((item) => {
    return {
      name: item.querySelector(".shopping-item-info strong").textContent.trim(),
      qty: Number(item.dataset.qty),
      unit: item.dataset.unit
    };
  });
}

function addSavedShoppingItem(savedItem) {
  const item = createShoppingItem(
    savedItem.name,
    Number(savedItem.qty) || 1,
    savedItem.unit || "count",
    "Saved"
  );
  document.getElementById("shoppingList").prepend(item);
  updateShoppingInventoryStatus(item);
}

function loadSelectedShoppingList(showMessage = true) {
  const selectedName = document.getElementById("savedListSelect").value;
  const list = getSavedLists().find((savedList) => savedList.name === selectedName);
  if (!list) {
    showSavedListMessage("Select a saved list to load.", true);
    return;
  }

  document.getElementById("shoppingList").replaceChildren();
  (Array.isArray(list.items) ? list.items : []).forEach(addSavedShoppingItem);
  activeShoppingFilter = "all";
  document.querySelectorAll(".shopping-filter").forEach((filterButton) => {
    filterButton.classList.toggle(
      "active",
      filterButton.textContent.trim() === "All"
    );
  });
  updateShoppingProgress();
  applyShoppingFilter();
  if (showMessage) {
    showSavedListMessage(`Loaded "${list.name}".`);
  }
}

function showNewShoppingListConfirm() {
  showInlineConfirmation("Clear current list?", clearCurrentShoppingList);
}

function showDeleteShoppingListConfirm() {
  const selectedName = document.getElementById("savedListSelect").value;
  if (selectedName) {
    showInlineConfirmation(`Delete "${selectedName}"?`, deleteSelectedShoppingList);
  }
}

function showInlineConfirmation(message, onConfirm) {
  clearSavedListAction();
  const action = document.getElementById("savedListAction");
  action.hidden = false;
  const text = document.createElement("span");
  text.textContent = message;
  const yesButton = document.createElement("button");
  yesButton.type = "button";
  yesButton.textContent = "Yes";
  yesButton.addEventListener("click", () => {
    onConfirm();
    clearSavedListAction();
  });
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", clearSavedListAction);
  action.append(text, yesButton, cancelButton);
}

function clearCurrentShoppingList() {
  document.getElementById("shoppingList").replaceChildren();
  updateShoppingProgress();
  showSavedListMessage("Current list cleared.");
}

function deleteSelectedShoppingList() {
  const selectedName = document.getElementById("savedListSelect").value;
  const lists = getSavedLists().filter((list) => list.name !== selectedName);
  saveSavedLists(lists);
  renderSavedListOptions();
  showSavedListMessage(`Deleted "${selectedName}".`);
}

renderSavedListOptions();
updateShoppingProgress();
updateShoppingProgress();

let currentDay = "Monday";


//storing meals per day of week
const mealPlans = {
  Monday: {
    breakfast: "",
    lunch: "",
    dinner: ""
  },
  Tuesday: {
    breakfast: "",
    lunch: "",
    dinner: ""
  },
  Wednesday: {
    breakfast: "",
    lunch: "",
    dinner: ""
  },
  Thursday: {
    breakfast: "",
    lunch: "",
    dinner: ""
  },
  Friday: {
    breakfast: "",
    lunch: "",
    dinner: ""
  },
  Saturday: {
    breakfast: "",
    lunch: "",
    dinner: ""
  },
  Sunday: {
    breakfast: "",
    lunch: "",
    dinner: ""
  }
};
// swaps day display and meals
function showDay(day, button) {
  currentDay = day;

  const buttons = document.querySelectorAll(".day-btn");
  buttons.forEach((btn) => btn.classList.remove("active"));
  button.classList.add("active");

  document.getElementById("selectedDay").textContent = day;

  document.querySelector(".meal-card:nth-child(1) p").textContent =
    mealPlans[day].breakfast || "No meal planned";

  document.querySelector(".meal-card:nth-child(2) p").textContent =
    mealPlans[day].lunch || "No meal planned";

  document.querySelector(".meal-card:nth-child(3) p").textContent =
    mealPlans[day].dinner || "No meal planned";
}

// adds customized meal to prep
function addMeal() {
  const mealType = document.getElementById("mealType").value;
  const mealName = document.getElementById("mealName").value.trim();

  if (!mealName) {
    document.getElementById("mealName").focus();
    return;
  }

  mealPlans[currentDay][mealType] = mealName;

  const cards = document.querySelectorAll(".meal-card");

  if (mealType === "breakfast") {
    cards[0].querySelector("p").textContent = mealName;
  }

  if (mealType === "lunch") {
    cards[1].querySelector("p").textContent = mealName;
  }

  if (mealType === "dinner") {
    cards[2].querySelector("p").textContent = mealName;
  }

  document.getElementById("mealName").value = "";
}

function recipeMeta(recipe) {
  return `${recipe.prepMins + recipe.cookMins} min · ${recipe.difficulty} · Serves ${recipe.servings}`;
}

const recipePreferences = {
  allergies: ["dairy"],
  diet: "None",
  hideAllergens: true,
  favorites: ["chicken-stir-fry"]
};
const recipeFilters = {
  vegetarian: false,
  "gluten-free": false,
  "dairy-free": false,
  "not-spicy": false,
  favorites: false
};

function normalizedName(name) {
  return name.trim().toLowerCase();
}

function recipeInventoryStatus(recipe) {
  return recipe.ingredients.map((ingredient) => ({
    ...ingredient,
    have: inventory.some((item) =>
      normalizedName(item.name) === normalizedName(ingredient.name) && item.qty > 0
    )
  }));
}

function recipeMatchesFilters(recipe, ignoreAllergies = false) {
  const tagMatch = Object.entries(recipeFilters).every(([filter, enabled]) => {
    if (!enabled) return true;
    if (filter === "not-spicy") return !recipe.tags.includes("spicy");
    if (filter === "favorites") return recipePreferences.favorites.includes(recipe.id);
    return recipe.tags.includes(filter);
  });
  const dietMatch = recipePreferences.diet !== "Vegetarian" ||
    recipe.tags.includes("vegetarian");
  const allergyMatch = ignoreAllergies || !recipePreferences.hideAllergens ||
    !recipe.allergens.some((allergen) => recipePreferences.allergies.includes(allergen));
  return tagMatch && dietMatch && allergyMatch;
}

function renderRecipeFilters() {
  const container = document.getElementById("recipeFilters");
  container.replaceChildren();
  const filterOptions = [
    ["vegetarian", "Vegetarian"],
    ["gluten-free", "Gluten-free"],
    ["dairy-free", "Dairy-free"],
    ["not-spicy", "Not spicy"],
    ["favorites", "Favorites"]
  ];
  const dropdown = document.createElement("details");
  dropdown.className = "recipe-filter-dropdown";
  const summary = document.createElement("summary");
  summary.textContent = "Filter recipes";
  const options = document.createElement("div");
  options.className = "recipe-filter-options";
  filterOptions.forEach(([key, label]) => {
    const optionLabel = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = key;
    checkbox.checked = recipeFilters[key];
    checkbox.addEventListener("change", () => {
      recipeFilters[key] = checkbox.checked;
      const selectedLabels = filterOptions
        .filter(([filterKey]) => recipeFilters[filterKey])
        .map(([, filterLabel]) => filterLabel);
      summary.textContent = selectedLabels.length
        ? `Filters: ${selectedLabels.join(", ")}`
        : "Filter recipes";
      renderRecipes();
    });
    optionLabel.append(checkbox, label);
    options.append(optionLabel);
  });
  const selectedLabels = filterOptions
    .filter(([key]) => recipeFilters[key])
    .map(([, label]) => label);
  summary.textContent = selectedLabels.length
    ? `Filters: ${selectedLabels.join(", ")}`
    : "Filter recipes";
  dropdown.append(summary, options);
  container.append(dropdown);
}

function renderRecipePreferences() {
  const panel = document.getElementById("recipePreferences");
  panel.replaceChildren();
  const allergyHeading = document.createElement("strong");
  allergyHeading.textContent = "My allergies";
  const allergyGroup = document.createElement("div");
  allergyGroup.className = "preference-options";
  ["gluten", "dairy", "eggs", "nuts", "soy"].forEach((allergen) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = recipePreferences.allergies.includes(allergen);
    checkbox.addEventListener("change", () => {
      recipePreferences.allergies = Array.from(allergyGroup.querySelectorAll("input:checked"))
        .map((input) => input.value);
      renderRecipes();
    });
    checkbox.value = allergen;
    label.append(checkbox, allergen);
    allergyGroup.append(label);
  });

  const dietLabel = document.createElement("strong");
  dietLabel.textContent = "Diet";
  const dietGroup = document.createElement("div");
  dietGroup.className = "preference-options";
  ["None", "Vegetarian"].forEach((diet) => {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "recipeDiet";
    radio.value = diet;
    radio.checked = recipePreferences.diet === diet;
    radio.addEventListener("change", () => {
      recipePreferences.diet = radio.value;
      recipeFilters.vegetarian = radio.value === "Vegetarian";
      renderRecipeFilters();
      renderRecipes();
    });
    label.append(radio, diet);
    dietGroup.append(label);
  });

  const hideLabel = document.createElement("label");
  const hideCheckbox = document.createElement("input");
  hideCheckbox.type = "checkbox";
  hideCheckbox.checked = recipePreferences.hideAllergens;
  hideCheckbox.addEventListener("change", () => {
    recipePreferences.hideAllergens = hideCheckbox.checked;
    renderRecipes();
  });
  hideLabel.append(hideCheckbox, "Hide recipes with my allergens");

  const doneButton = document.createElement("button");
  doneButton.type = "button";
  doneButton.textContent = "Done";
  doneButton.addEventListener("click", () => {
    panel.hidden = true;
  });
  panel.append(allergyHeading, allergyGroup, dietLabel, dietGroup, hideLabel, doneButton);
}

function toggleRecipePreferences() {
  const panel = document.getElementById("recipePreferences");
  panel.hidden = !panel.hidden;
  if (!panel.hidden) renderRecipePreferences();
}

function showAddRecipeModal() {
  if (document.getElementById("addRecipeModal")) {
    return;
  }

  const modal = document.createElement("div");
  modal.id = "addRecipeModal";
  modal.className = "add-recipe-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "addRecipeTitle");

  const panel = document.createElement("form");
  panel.className = "add-recipe-panel";
  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(panel);
    const ingredientRows = Array.from(panel.querySelectorAll(".new-recipe-ingredient"));
    const stepInputs = Array.from(panel.querySelectorAll("[name='step']"));
    const ingredients = ingredientRows.map((row) => ({
      name: row.querySelector("[name='ingredientName']").value.trim(),
      qty: Number(row.querySelector("[name='ingredientQty']").value),
      unit: row.querySelector("[name='ingredientUnit']").value
    }));
    const error = panel.querySelector(".add-recipe-error");
    const cookMins = Number(formData.get("cookMins"));
    const servings = Number(formData.get("servings"));
    const steps = stepInputs.map((input) => input.value.trim()).filter(Boolean);

    if (!formData.get("name").trim() || !Number.isFinite(cookMins) || cookMins <= 0 ||
      !Number.isFinite(servings) || servings <= 0 || !ingredients.length ||
      ingredients.some((ingredient) =>
        !ingredient.name || !Number.isFinite(ingredient.qty) || ingredient.qty <= 0
      ) || !steps.length) {
      error.textContent = "Enter all recipe details, at least one ingredient with a positive quantity, and one step.";
      return;
    }

    const recipe = {
      id: `custom-${Date.now()}`,
      name: formData.get("name").trim(),
      prepMins: 0,
      cookMins,
      difficulty: formData.get("difficulty"),
      servings,
      tags: [],
      allergens: [],
      ingredients,
      steps
    };
    recipes.push(recipe);
    if (formData.get("addMissingIngredients") === "on") {
      addMissingIngredients(recipeInventoryStatus(recipe)
        .filter((ingredient) => !ingredient.have));
    }
    if (formData.get("saveIngredients") === "on") {
      const savedLists = getSavedLists();
      const savedList = {
        name: recipe.name,
        type: "recipe",
        items: recipe.ingredients.map((ingredient) => ({ ...ingredient }))
      };
      const existingIndex = savedLists.findIndex(
        (list) => list.name.toLowerCase() === recipe.name.toLowerCase()
      );
      if (existingIndex >= 0) {
        savedLists[existingIndex] = savedList;
      } else {
        savedLists.push(savedList);
      }
      saveSavedLists(savedLists);
      renderSavedListOptions(recipe.name);
    }
    modal.remove();
    renderRecipes();
  });

  const title = document.createElement("h3");
  title.id = "addRecipeTitle";
  title.textContent = "Add your recipe";
  panel.append(title);

  const fields = [
    ["name", "Recipe name", "text", "Recipe name"],
    ["cookMins", "Time to cook (minutes)", "number", "60"],
    ["servings", "Serves", "number", "4"]
  ];
  fields.forEach(([name, labelText, type, placeholder]) => {
    const label = document.createElement("label");
    label.textContent = labelText;
    const input = document.createElement("input");
    input.name = name;
    input.type = type;
    input.placeholder = placeholder;
    input.required = true;
    if (type === "number") {
      input.min = "1";
      input.step = "1";
    }
    label.append(input);
    panel.append(label);
  });

  const difficultyLabel = document.createElement("label");
  difficultyLabel.textContent = "Difficulty";
  const difficulty = document.createElement("select");
  difficulty.name = "difficulty";
  ["Easy", "Medium", "Hard"].forEach((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    difficulty.append(option);
  });
  difficultyLabel.append(difficulty);
  panel.append(difficultyLabel);

  const ingredientsHeading = document.createElement("h4");
  ingredientsHeading.textContent = "Ingredients";
  const ingredientsList = document.createElement("div");
  ingredientsList.className = "new-recipe-list";
  const addIngredientButton = document.createElement("button");
  addIngredientButton.type = "button";
  addIngredientButton.className = "new-recipe-secondary-button";
  addIngredientButton.textContent = "+ Add ingredient";
  addIngredientButton.addEventListener("click", () => {
    ingredientsList.append(createNewIngredientRow());
  });
  panel.append(ingredientsHeading, ingredientsList, addIngredientButton);
  ingredientsList.append(createNewIngredientRow());

  const stepsHeading = document.createElement("h4");
  stepsHeading.textContent = "Steps";
  const stepsList = document.createElement("div");
  stepsList.className = "new-recipe-list";
  const addStepButton = document.createElement("button");
  addStepButton.type = "button";
  addStepButton.className = "new-recipe-secondary-button";
  addStepButton.textContent = "+ Add step";
  addStepButton.addEventListener("click", () => {
    stepsList.append(createNewStepInput());
    updateStepNumbers(stepsList);
  });
  panel.append(stepsHeading, stepsList, addStepButton);
  stepsList.append(createNewStepInput());
  updateStepNumbers(stepsList);

  const error = document.createElement("p");
  error.className = "add-recipe-error";
  error.setAttribute("role", "alert");
  panel.append(error);

  const options = document.createElement("div");
  options.className = "add-recipe-options";
  [
    ["addMissingIngredients", "Add missing ingredients to shopping list"],
    ["saveIngredients", "Save recipe ingredients as a shopping list"]
  ].forEach(([name, text]) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = name;
    label.append(checkbox, text);
    options.append(label);
  });
  panel.append(options);

  const actions = document.createElement("div");
  actions.className = "add-recipe-actions";
  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());
  const saveButton = document.createElement("button");
  saveButton.type = "submit";
  saveButton.className = "btn-add";
  saveButton.textContent = "Finish";
  actions.append(cancelButton, saveButton);
  panel.append(actions);
  modal.append(panel);
  document.querySelector(".device").append(modal);
  panel.querySelector("[name='name']").focus();
}

function createNewIngredientRow() {
  const row = document.createElement("div");
  row.className = "new-recipe-ingredient";
  const nameInput = document.createElement("input");
  nameInput.name = "ingredientName";
  nameInput.type = "text";
  nameInput.placeholder = "Ingredient name";
  nameInput.required = true;
  const quantityInput = document.createElement("input");
  quantityInput.name = "ingredientQty";
  quantityInput.type = "number";
  quantityInput.min = "0.01";
  quantityInput.step = "0.01";
  quantityInput.placeholder = "Qty";
  quantityInput.required = true;
  const unitSelect = document.createElement("select");
  unitSelect.name = "ingredientUnit";
  ["count", "slices", "oz", "lb", "gal", "cup", "can", "box", "bottle", "bag", "clove", "tbsp", "tsp"]
    .forEach((unit) => {
      const option = document.createElement("option");
      option.value = unit;
      option.textContent = unitLabel(unit);
      unitSelect.append(option);
    });
  nameInput.addEventListener("input", () => {
    const matchingItem = inventory.find((item) =>
      normalizedName(item.name) === normalizedName(nameInput.value)
    );
    unitSelect.disabled = Boolean(matchingItem);
    if (matchingItem) {
      unitSelect.value = matchingItem.unit;
    }
  });
  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "new-recipe-remove-button";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => row.remove());
  row.append(nameInput, quantityInput, unitSelect, removeButton);
  return row;
}

function createNewStepInput() {
  const row = document.createElement("div");
  row.className = "new-recipe-step";
  const number = document.createElement("span");
  number.className = "new-recipe-step-number";
  const input = document.createElement("input");
  input.name = "step";
  input.type = "text";
  input.placeholder = "Describe this step";
  input.required = true;
  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "new-recipe-remove-button";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => {
    row.remove();
    updateStepNumbers(row.parentElement);
  });
  row.append(number, input, removeButton);
  return row;
}

function updateStepNumbers(stepsList) {
  stepsList.querySelectorAll(".new-recipe-step-number").forEach((number, index) => {
    number.textContent = `${index + 1}.`;
  });
}

function filterRecipes() {
  renderRecipes();
}

function renderRecipes() {
  const list = document.getElementById("recipeList");
  list.replaceChildren();
  let visibleCount = 0;
  let hiddenByAllergy = 0;

  recipes.forEach((recipe) => {
    const hasUserAllergy = recipe.allergens.some((allergen) =>
      recipePreferences.allergies.includes(allergen)
    );
    if (recipePreferences.hideAllergens && hasUserAllergy && recipeMatchesFilters(recipe, true)) {
      hiddenByAllergy++;
    }
    if (!recipeMatchesFilters(recipe)) return;
    visibleCount++;
    const card = document.createElement("button");
    card.type = "button";
    card.className = "recipe-card";
    card.addEventListener("click", () => showRecipeDetail(recipe.id));

    const content = document.createElement("span");
    content.className = "recipe-card-content";
    const name = document.createElement("strong");
    name.textContent = recipe.name;
    const meta = document.createElement("span");
    meta.className = "recipe-meta";
    meta.textContent =
      `${recipe.prepMins + recipe.cookMins} min · ${recipe.difficulty} · ${recipe.ingredients.length} ingredients`;
    content.append(name, meta);

    const status = document.createElement("span");
    status.className = "recipe-stock-status";
    const missingCount = recipeInventoryStatus(recipe).filter((ingredient) => !ingredient.have).length;
    status.textContent = missingCount
      ? `Missing ${missingCount} ${missingCount === 1 ? "ing" : "ings"}`
      : "Have all ings";
    status.classList.add(missingCount ? "missing" : "have-all");

    const tags = document.createElement("span");
    tags.className = "recipe-tags";
    recipe.tags.forEach((tag) => {
      const chip = document.createElement("span");
      chip.className = "recipe-tag";
      chip.textContent = tag;
      tags.append(chip);
    });

    card.append(content, status, tags);
    list.append(card);
  });

  const noMatch = document.createElement("p");
  noMatch.className = "no-recipes";
  noMatch.textContent = visibleCount ? "" : "No recipes match";
  list.append(noMatch);
  document.getElementById("hiddenRecipeMessage").textContent =
    hiddenByAllergy ? `${hiddenByAllergy} hidden due to your allergies` : "";
}

function showRecipeDetail(recipeId) {
  const recipe = recipes.find((item) => item.id === recipeId);
  if (!recipe) {
    return;
  }

  const list = document.getElementById("recipeList");
  const header = document.querySelector(".recipe-header");
  const detail = document.getElementById("recipeDetail");
  list.hidden = true;
  header.hidden = true;
  document.getElementById("recipeFilters").hidden = true;
  document.getElementById("hiddenRecipeMessage").hidden = true;
  detail.hidden = false;
  detail.replaceChildren();

  const topBar = document.createElement("div");
  topBar.className = "recipe-detail-topbar";
  const backButton = document.createElement("button");
  backButton.type = "button";
  backButton.className = "recipe-back";
  backButton.textContent = "‹ Back";
  backButton.addEventListener("click", showRecipeList);
  const heading = document.createElement("div");
  heading.className = "recipe-detail-heading";
  const title = document.createElement("h3");
  title.textContent = recipe.name;
  const meta = document.createElement("p");
  meta.textContent = recipeMeta(recipe);
  heading.append(title, meta);
  const favoriteButton = document.createElement("button");
  favoriteButton.type = "button";
  favoriteButton.className = "recipe-favorite";
  favoriteButton.textContent = recipePreferences.favorites.includes(recipe.id) ? "★" : "☆";
  favoriteButton.setAttribute("aria-label", "Toggle favorite");
  favoriteButton.addEventListener("click", () => {
    const index = recipePreferences.favorites.indexOf(recipe.id);
    if (index >= 0) recipePreferences.favorites.splice(index, 1);
    else recipePreferences.favorites.push(recipe.id);
    favoriteButton.textContent = recipePreferences.favorites.includes(recipe.id) ? "★" : "☆";
  });
  topBar.append(backButton, heading, favoriteButton);

  const allergy = recipe.allergens.find((allergen) => recipePreferences.allergies.includes(allergen));
  if (allergy) {
    const allergyBanner = document.createElement("div");
    allergyBanner.className = "recipe-allergy-banner";
    allergyBanner.textContent = `⚠ Contains ${allergy} — on your allergy list`;
    detail.append(allergyBanner);
  }

  const columns = document.createElement("div");
  columns.className = "recipe-detail-columns";
  const ingredientsSection = document.createElement("section");
  const ingredientsHeading = document.createElement("h4");
  ingredientsHeading.textContent = "Ingredients";
  const ingredients = document.createElement("ul");
  const statusItems = recipeInventoryStatus(recipe);
  statusItems.forEach((ingredient) => {
    const item = document.createElement("li");
    item.classList.add(ingredient.have ? "ingredient-have" : "ingredient-missing");
    item.textContent = ingredient.have
      ? `✓ ${ingredient.qty} ${unitLabel(ingredient.unit)} ${ingredient.name}`
      : `✗ Missing ${ingredient.qty} ${unitLabel(ingredient.unit)} ${ingredient.name}`;
    ingredients.append(item);
  });
  ingredientsSection.append(ingredientsHeading, ingredients);

  const stepsSection = document.createElement("section");
  const stepsHeading = document.createElement("h4");
  stepsHeading.textContent = "Steps";
  const steps = document.createElement("ol");
  recipe.steps.forEach((step) => {
    const item = document.createElement("li");
    item.textContent = step;
    steps.append(item);
  });
  stepsSection.append(stepsHeading, steps);
  columns.append(ingredientsSection, stepsSection);
  const missing = statusItems.filter((ingredient) => !ingredient.have);
  const missingAction = document.createElement("div");
  missingAction.className = "missing-recipe-action";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "btn-add";
  addButton.textContent = missing.length ? "Add missing to Shopping List" : "You have everything";
  addButton.disabled = !missing.length;
  const result = document.createElement("span");
  addButton.addEventListener("click", () => {
    const added = addMissingIngredients(missing);
    result.textContent = `Added ${added} items to Shopping List`;
    if (!missingAction.querySelector(".view-shopping-list")) {
      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.className = "view-shopping-list";
      viewButton.textContent = "View list";
      viewButton.addEventListener("click", () => {
        document.querySelector(".tablink[onclick*=\"shoppinglist\"]").click();
      });
      missingAction.append(viewButton);
    }
  });
  missingAction.append(addButton, result);
  const scheduleBox = document.createElement("div");
  scheduleBox.className = "recipe-schedule-box";
  const scheduleHeading = document.createElement("h4");
  scheduleHeading.textContent = "Schedule into Weekly Planner";
  scheduleBox.append(scheduleHeading);
  const scheduleControls = document.createElement("div");
  scheduleControls.className = "recipe-schedule-controls";
  const daySelect = document.createElement("select");
  daySelect.id = "recipeScheduleDay";
  daySelect.setAttribute("aria-label", "Select Day");
  ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].forEach((day) => {
    const opt = document.createElement("option");
    opt.value = day;
    opt.textContent = day;
    daySelect.append(opt);
  });
  const mealSelect = document.createElement("select");
  mealSelect.id = "recipeScheduleMealType";
  mealSelect.setAttribute("aria-label", "Select Meal Type");
  [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"]].forEach(([val, label]) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    mealSelect.append(opt);
  });
  const scheduleBtn = document.createElement("button");
  scheduleBtn.type = "button";
  scheduleBtn.className = "btn-schedule-recipe";
  scheduleBtn.textContent = "+ Add to Meal Prep";
  const scheduleStatus = document.createElement("span");
  scheduleStatus.className = "recipe-schedule-status";
  scheduleBtn.addEventListener("click", () => {
    const selectedDay = daySelect.value;
    const selectedMeal = mealSelect.value;
    mealPlans[selectedDay][selectedMeal] = recipe.name;
    const freshStatusItems = recipeInventoryStatus(recipe);
    const missing = freshStatusItems.filter((ingredient) => !ingredient.have);
    if (missing.length > 0) {
      scheduleStatus.className = "recipe-schedule-status warning";
      scheduleStatus.textContent = `Scheduled for ${selectedDay}! Missing ${missing.length} ingredients.`;
      showInlineConfirmation(`Add ${missing.length} missing items to Shopping List?`, () => {
        addMissingIngredients(missing);
        scheduleStatus.textContent = `Scheduled for ${selectedDay} & missing items added to cart!`;
      });
    } else {
      scheduleStatus.className = "recipe-schedule-status success";
      scheduleStatus.textContent = `Scheduled for ${selectedDay}! All ingredients are in stock.`;
    }
    const dayButtons = document.querySelectorAll(".day-btn");
    const dayLabels = {
      Monday: "Mon",
      Tuesday: "Tue",
      Wednesday: "Wed",
      Thursday: "Thu",
      Friday: "Fri",
      Saturday: "Sat",
      Sunday: "Sun"
    };
    const selectedDayBtn = Array.from(dayButtons).find(
      (button) => button.textContent.trim() === dayLabels[selectedDay]
    );
    if (selectedDayBtn) {
      showDay(selectedDay, selectedDayBtn);
    }
  });
  scheduleControls.append(daySelect, mealSelect, scheduleBtn);
  scheduleBox.append(scheduleControls, scheduleStatus);

  detail.append(topBar, columns, missingAction, scheduleBox);
}

function showRecipeList() {
  document.getElementById("recipeDetail").hidden = true;
  document.getElementById("recipeList").hidden = false;
  document.querySelector(".recipe-header").hidden = false;
  document.getElementById("recipeFilters").hidden = false;
  document.getElementById("hiddenRecipeMessage").hidden = false;
  filterRecipes();
}

function addMissingIngredients(missingIngredients) {
  let added = 0;
  missingIngredients.forEach((ingredient) => {
    const existing = Array.from(document.querySelectorAll("#shoppingList .shopping-item"))
      .find((item) => normalizedName(item.querySelector(".shopping-item-info strong").textContent) === normalizedName(ingredient.name));
    if (existing) {
      const currentQty = Number(existing.dataset.qty);
      const nextQty = Number((currentQty + ingredient.qty).toFixed(2));
      existing.dataset.qty = nextQty;
      const unit = existing.dataset.unit;
      const step = UNIT_STEPS[unit] ?? 1;
      existing.querySelector(".quantity-stepper").replaceWith(
        createShoppingStepper(existing, nextQty, unit, step)
      );
    } else {
      document.getElementById("shoppingList").prepend(
        createShoppingItem(ingredient.name, ingredient.qty, ingredient.unit, "Other")
      );
    }
    added++;
  });
  updateShoppingProgress();
  applyShoppingFilter();
  return added;
}

renderRecipeFilters();
renderRecipes();