let refreshOpenRecipeIngredients = null;

// Tab Switching
function displayTab(tabName, tabButton) {
  const tabcontents = document.getElementsByClassName("tabcontent");
  for (let i = 0; i < tabcontents.length; i++) {
    tabcontents[i].style.display = "none";
  }

  const activeContent = document.getElementById(tabName);
  if (activeContent) {
    const usesInnerScroll = ["inventory", "shoppinglist", "recipes"].includes(tabName);
    activeContent.style.display = usesInnerScroll ? "flex" : "block";
  }

  if (tabName === "recipes" && refreshOpenRecipeIngredients) {
    refreshOpenRecipeIngredients();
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
const TODAY = new Date(2026, 10, 7);
TODAY.setHours(0, 0, 0, 0);
const inventoryToday = document.getElementById("inventoryToday");
inventoryToday.dateTime = [
  TODAY.getFullYear(),
  String(TODAY.getMonth() + 1).padStart(2, "0"),
  String(TODAY.getDate()).padStart(2, "0")
].join("-");
inventoryToday.textContent = `${TODAY.getMonth() + 1}/${TODAY.getDate()}`;
let inventory = structuredClone(INVENTORY);
let activeLocation = "all";
let inventorySort = { key: "expires", direction: 1 };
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

function sortInventory(key) {
  if (inventorySort.key === key) {
    inventorySort.direction *= -1;
  } else {
    inventorySort = { key, direction: 1 };
  }
  renderInventory();
  applyInventoryFilters();
}

function confirmClearInventory() {
  if (!inventory.length || document.getElementById("clearInventoryModal")) {
    return;
  }

  const modal = document.createElement("div");
  modal.id = "clearInventoryModal";
  modal.className = "inventory-zero-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "clearInventoryTitle");

  const panel = document.createElement("div");
  panel.className = "inventory-zero-modal-panel";

  const title = document.createElement("h3");
  title.id = "clearInventoryTitle";
  title.textContent = "Clear entire inventory?";

  const message = document.createElement("span");
  message.className = "inventory-zero-modal-message";
  message.textContent = `This will permanently remove all ${inventory.length} items from your inventory.`;

  const actions = document.createElement("div");
  actions.className = "inventory-zero-modal-actions";

  const confirmButton = document.createElement("button");
  confirmButton.type = "button";
  confirmButton.style.backgroundColor = "var(--danger)";
  confirmButton.style.color = "#ffffff";
  confirmButton.textContent = "Yes, clear all";
  confirmButton.addEventListener("click", () => {
    inventory = [];
    modal.remove();
    renderInventory();
    updateShoppingInventoryStatuses();
  });

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => modal.remove());

  actions.append(confirmButton, cancelButton);
  panel.append(title, message, actions);
  modal.append(panel);
  document.querySelector(".device").append(modal);
  cancelButton.focus();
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

  let expiredCount = 0;
  let expiringCount = 0;
  inventory.forEach((inventoryItem) => {
    const expires = parseStoredDate(inventoryItem.expires);
    const daysUntilExpiration = Math.ceil((expires - TODAY) / 86400000);
    if (expires < TODAY) {
      expiredCount += 1;
    } else if (daysUntilExpiration <= 3) {
      expiringCount += 1;
    }
  });
  document.getElementById("expiredInventoryCount").textContent = expiredCount;
  document.getElementById("expiringInventoryCount").textContent = expiringCount;

  const sortedInventory = inventorySort.key
    ? [...inventory].sort((a, b) => {
      const comparison = inventorySort.key === "name"
        ? a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
        : parseStoredDate(a.expires) - parseStoredDate(b.expires);
      return comparison * inventorySort.direction;
    })
    : inventory;

  document.querySelectorAll(".inventory-sort-button").forEach((button) => {
    const key = button.dataset.sortKey;
    const sorted = inventorySort.key === key;
    const direction = inventorySort.direction === 1 ? "ascending" : "descending";
    button.closest("th").setAttribute("aria-sort", sorted ? direction : "none");
    button.querySelector(".sort-indicator").textContent = sorted
      ? (inventorySort.direction === 1 ? " ▲" : " ▼")
      : "";
    button.setAttribute(
      "aria-label",
      `Sort by ${key === "name" ? "item name" : "expiration date"}${sorted ? `, currently ${direction}` : ""}`
    );
  });

  sortedInventory.forEach((inventoryItem) => {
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
    const cue = document.createElement("span");
    cue.className = "inv-row-cue";
    cue.setAttribute("aria-hidden", "true");
    cue.textContent = " ›";
    nameCell.append(cue);

    const locationCell = document.createElement("td");
    locationCell.textContent = locationAbbreviations[inventoryItem.location] || inventoryItem.location;
    const expirationCell = document.createElement("td");
    expirationCell.textContent = formatExpiration(inventoryItem.expires);
    const expires = parseStoredDate(inventoryItem.expires);
    const daysUntilExpiration = Math.ceil((expires - TODAY) / 86400000);
    if (expires < TODAY) {
      expirationCell.className = "expired";
      row.classList.add("expired");
    } else if (daysUntilExpiration <= 3) {
      expirationCell.className = "exp-soon";
      row.classList.add("exp-soon");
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
      error.textContent = "Enter a name, valid non-negative quantity, and expiration date.";
      return;
    }

    inventoryItem.name = name;
    inventoryItem.location = formData.get("location");
    inventoryItem.qty = quantity;
    inventoryItem.unit = formData.get("unit");
    inventoryItem.expires = expires;
    modal.remove();
    renderInventory();
    applyInventoryFilters();
    updateShoppingInventoryStatuses();
  });

  const header = document.createElement("div");
  header.className = "inventory-edit-modal-header";
  const title = document.createElement("h3");
  title.id = "inventoryEditModalTitle";
  title.textContent = `Edit ${inventoryItem.name}`;
  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "inventory-item-remove-button";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => {
    removeButton.hidden = true;
    const confirmation = document.createElement("div");
    confirmation.className = "inventory-remove-confirm";
    confirmation.setAttribute("role", "group");
    confirmation.setAttribute("aria-label", "Confirm removing inventory item");

    const message = document.createElement("span");
    message.textContent = `Are you sure you want to remove ${inventoryItem.name} from inventory?`;
    message.setAttribute("role", "alert");

    const confirmButton = document.createElement("button");
    confirmButton.type = "button";
    confirmButton.className = "inventory-remove-confirm-button";
    confirmButton.textContent = "Yes, remove";
    confirmButton.addEventListener("click", () => {
      inventory = inventory.filter((item) => item.id !== inventoryItem.id);
      modal.remove();
      renderInventory();
      applyInventoryFilters();
      updateShoppingInventoryStatuses();
    });

    const cancelButton = document.createElement("button");
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";
    cancelButton.addEventListener("click", () => {
      confirmation.remove();
      removeButton.hidden = false;
      removeButton.focus();
    });

    confirmation.append(message, confirmButton, cancelButton);
    header.after(confirmation);
    confirmButton.focus();
  });
  header.append(title, removeButton);

  const nameLabelElement = document.createElement("label");
  nameLabelElement.textContent = "Item name";
  const nameInput = document.createElement("input");
  nameInput.name = "name";
  nameInput.type = "text";
  nameInput.value = inventoryItem.name;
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

  const quantityLabel = document.createElement("label");
  quantityLabel.textContent = "Quantity";
  quantityLabel.append(createModalQuantityControl("quantity", inventoryItem.qty, 0, UNIT_STEPS[unitSelect.value] ?? 1, () =>
    UNIT_STEPS[unitSelect.value] ?? 1
  ));
  panel.append(quantityLabel);

  const locLabel = document.createElement("label");
  locLabel.textContent = "Location";
  const locSelect = document.createElement("select");
  locSelect.name = "location";
  locSelect.required = true;
  ["Fridge", "Cabinet", "Freezer"].forEach((optionValue) => {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = unitLabel(optionValue);
    option.selected = optionValue === inventoryItem.location;
    locSelect.append(option);
  });
  locLabel.append(locSelect);
  panel.append(locLabel);

  const expirationLabel = document.createElement("label");
  expirationLabel.textContent = "Expiration date";
  const expirationInput = document.createElement("input");
  expirationInput.name = "expires";
  expirationInput.type = "date";
  expirationInput.value = inventoryItem.expires;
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
  panel.prepend(header);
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

function normalizeDateInput(value) {
  if (typeof value !== "string") {
    return null;
  }
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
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
      createShoppingItem(inventoryItem.name, 1, inventoryItem.unit)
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

  const expirationInput = document.createElement("input");
  expirationInput.type = "date";
  expirationInput.value = "2026-11-12";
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
      error.textContent = "Enter a name, valid non-negative quantity, and expiration date.";
      expirationInput.focus();
      return;
    }

    inventory.unshift({
      id: `inventory-${Date.now()}`,
      name: nameInput.value.trim(),
      qty: quantity,
      unit: unitSelect.value,
      location: locSelect.value,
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
    expiresInput.type = "date";
    expiresInput.value = "2026-11-12";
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

    const item = createShoppingItem(name, quantity, unitSelect.value);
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

function createShoppingItem(name, quantity, unit) {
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
    savedItem.unit || "count"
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

renderSavedListOptions("Spaghetti Bolognese");
loadSelectedShoppingList(false);

let currentDay = "Monday";

// Storing meals per day of week
const mealPlans = {
  Monday: { breakfast: "", lunch: "", dinner: "" },
  Tuesday: { breakfast: "", lunch: "", dinner: "" },
  Wednesday: { breakfast: "", lunch: "", dinner: "" },
  Thursday: { breakfast: "", lunch: "", dinner: "" },
  Friday: { breakfast: "", lunch: "", dinner: "" },
  Saturday: { breakfast: "", lunch: "", dinner: "" },
  Sunday: { breakfast: "", lunch: "", dinner: "" }
};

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

function addMeal() {
  const mealType = document.getElementById("mealType").value;
  const mealName = document.getElementById("mealName").value.trim();

  if (!mealName) {
    document.getElementById("mealName").focus();
    return;
  }

  mealPlans[currentDay][mealType] = mealName;

  const cards = document.querySelectorAll(".meal-card");
  if (mealType === "breakfast") cards[0].querySelector("p").textContent = mealName;
  if (mealType === "lunch") cards[1].querySelector("p").textContent = mealName;
  if (mealType === "dinner") cards[2].querySelector("p").textContent = mealName;

  document.getElementById("mealName").value = "";
}

function recipeMeta(recipe) {
  return `${recipe.prepMins + recipe.cookMins} min · ${recipe.difficulty} · Serves ${recipe.servings}`;
}

const recipePreferences = {
  allergies: ["dairy"],
  hideAllergens: true,
  favorites: ["chicken-stir-fry"]
};
const recipeFilters = {
  vegetarian: false,
  "gluten-free": false,
  "dairy-free": false,
  "nut-free": false,
  spicy: false,
  favorites: false
};

function normalizedName(name) {
  return name.trim().toLowerCase();
}

function recipeIngredientStatus(ingredient) {
  const matchesIngredient = (item) =>
    normalizedName(item.name) === normalizedName(ingredient.name) &&
    item.unit === ingredient.unit;
  const inventoryQty = Number(inventory
    .filter(matchesIngredient)
    .reduce((total, item) => total + item.qty, 0)
    .toFixed(2));
  const shoppingQty = Number(Array.from(
    document.querySelectorAll("#shoppingList .shopping-item")
  )
    .filter((item) =>
      normalizedName(item.querySelector(".shopping-item-info strong").textContent) ===
        normalizedName(ingredient.name) &&
      item.dataset.unit === ingredient.unit
    )
    .reduce((total, item) => total + Number(item.dataset.qty), 0)
    .toFixed(2));
  const missingQty = Math.max(
    Number((ingredient.qty - inventoryQty - shoppingQty).toFixed(2)),
    0
  );
  const have = inventoryQty >= ingredient.qty;

  return {
    ...ingredient,
    inventoryQty,
    shoppingQty,
    missingQty,
    have,
    inShoppingList: !have && shoppingQty > 0
  };
}

function recipeInventoryStatus(recipe) {
  return recipe.ingredients.map(recipeIngredientStatus);
}

function recipeMatchesFilters(recipe, ignoreAllergies = false) {
  const tagMatch = Object.entries(recipeFilters).every(([filter, enabled]) => {
    if (!enabled) return true;
    if (filter === "favorites") return recipePreferences.favorites.includes(recipe.id);
    if (filter === "nut-free") return !recipe.allergens.includes("nuts");
    return recipe.tags.includes(filter);
  });
  const allergyMatch = ignoreAllergies || !recipePreferences.hideAllergens ||
    !recipe.allergens.some((allergen) => recipePreferences.allergies.includes(allergen));
  return tagMatch && allergyMatch;
}

function renderRecipeFilters() {
  const container = document.getElementById("recipeFilters");
  container.replaceChildren();
  const filterOptions = [
    ["favorites", "Favs"],
    ["gluten-free", "GF"],
    ["dairy-free", "DF"],
    ["nut-free", "NF"],
    ["vegetarian", "Veg"],
    ["spicy", "Spicy"]
  ];
  filterOptions.forEach(([key, label]) => {
    const optionLabel = document.createElement("label");
    optionLabel.className = key === "favorites"
      ? "recipe-filter-option recipe-filter-favorites"
      : "recipe-filter-option";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = key;
    checkbox.checked = recipeFilters[key];
    let favoriteStar;
    if (key === "favorites") {
      checkbox.className = "recipe-favorites-checkbox";
      checkbox.setAttribute("aria-label", "Filter favorite recipes");
      optionLabel.title = "Filter favorite recipes";
      favoriteStar = document.createElement("span");
      favoriteStar.className = "recipe-favorites-filter-star";
      favoriteStar.setAttribute("aria-hidden", "true");
      favoriteStar.textContent = checkbox.checked ? "★" : "☆";
    }
    checkbox.addEventListener("change", () => {
      recipeFilters[key] = checkbox.checked;
      if (favoriteStar) {
        favoriteStar.textContent = checkbox.checked ? "★" : "☆";
      }
      const dietCheckbox = document.querySelector(
        `#recipePreferences [name="recipeDiet"][value="${key}"]`
      );
      if (dietCheckbox) dietCheckbox.checked = checkbox.checked;
      renderRecipes();
    });
    if (favoriteStar) {
      optionLabel.append(checkbox, favoriteStar, document.createTextNode(label));
    } else {
      optionLabel.append(checkbox, document.createTextNode(label));
    }
    container.append(optionLabel);
  });
}

function renderRecipePreferences() {
  const panel = document.getElementById("recipePreferences");
  panel.replaceChildren();
  const allergyHeading = document.createElement("strong");
  allergyHeading.textContent = "My allergies:";
  const allergyGroup = document.createElement("div");
  allergyGroup.className = "preference-options";
  ["gluten", "dairy", "nuts"].forEach((allergen) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = recipePreferences.allergies.includes(allergen);
    checkbox.addEventListener("change", () => {
      recipePreferences.allergies = Array.from(allergyGroup.querySelectorAll("input:checked"))
        .map((input) => input.value);
      syncAllergyRecipeFilters(allergen);
      renderRecipeFilters();
      renderRecipes();
    });
    checkbox.value = allergen;
    label.append(checkbox, allergen);
    allergyGroup.append(label);
  });

  const dietLabel = document.createElement("strong");
  dietLabel.className = "recipe-preference-diet-heading";
  dietLabel.textContent = "Diet:";
  const dietRow = document.createElement("div");
  dietRow.className = "recipe-preference-diet-row";
  const dietGroup = document.createElement("div");
  dietGroup.className = "preference-options";
  [["vegetarian", "Veg"], ["spicy", "Spicy"]].forEach(([filter, labelText]) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "recipeDiet";
    checkbox.value = filter;
    checkbox.checked = recipeFilters[filter];
    checkbox.addEventListener("change", () => {
      recipeFilters[filter] = checkbox.checked;
      renderRecipeFilters();
      renderRecipes();
    });
    label.append(checkbox, labelText);
    dietGroup.append(label);
  });
  dietRow.append(dietLabel, dietGroup);

  const hideLabel = document.createElement("label");
  const hideCheckbox = document.createElement("input");
  hideCheckbox.type = "checkbox";
  hideCheckbox.checked = recipePreferences.hideAllergens;
  hideCheckbox.addEventListener("change", () => {
    recipePreferences.hideAllergens = hideCheckbox.checked;
    syncAllergyRecipeFilters();
    renderRecipeFilters();
    renderRecipes();
  });
  hideLabel.append(hideCheckbox, "Hide recipes with my allergens");

  const doneButton = document.createElement("button");
  doneButton.type = "button";
  doneButton.textContent = "Done";
  doneButton.addEventListener("click", () => {
    panel.hidden = true;
  });
  panel.append(allergyHeading, allergyGroup, dietRow, hideLabel, doneButton);
}

function syncAllergyRecipeFilters(allergen) {
  if (!allergen || allergen === "nuts") {
    recipeFilters["nut-free"] = recipePreferences.allergies.includes("nuts");
  }
  if (!recipePreferences.hideAllergens) return;
  if (!allergen || allergen === "gluten") {
    recipeFilters["gluten-free"] = recipePreferences.allergies.includes("gluten");
  }
  if (!allergen || allergen === "dairy") {
    recipeFilters["dairy-free"] = recipePreferences.allergies.includes("dairy");
  }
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
    if (type === "number") {
      label.append(createModalQuantityControl(name, Number(placeholder), 1, 1, () => 1));
    } else {
      const input = document.createElement("input");
      input.name = name;
      input.type = type;
      input.placeholder = placeholder;
      input.required = true;
      label.append(input);
    }
    panel.append(label);
  });

  const difficultyLabel = document.createElement("label");
  difficultyLabel.textContent = "Difficulty";
  const difficulty = document.createElement("select");
  difficulty.name = "difficulty";
  ["Easy", "Med", "Hard"].forEach((value) => {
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
  const unitSelect = document.createElement("select");
  unitSelect.name = "ingredientUnit";
  ["count", "slices", "oz", "lb", "gal", "cup", "can", "box", "bottle", "bag", "clove", "tbsp", "tsp"]
    .forEach((unit) => {
      const option = document.createElement("option");
      option.value = unit;
      option.textContent = unitLabel(unit);
      unitSelect.append(option);
    });

  const quantityControl = createModalQuantityControl(
    "ingredientQty",
    "",
    0,
    UNIT_STEPS[unitSelect.value] ?? 1,
    () => UNIT_STEPS[unitSelect.value] ?? 1
  );
  const quantityInput = quantityControl.querySelector("input");
  quantityInput.placeholder = "Qty";
  quantityInput.step = "0.01";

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
  row.append(nameInput, quantityControl, unitSelect, removeButton);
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
    const card = document.createElement("article");
    card.className = "recipe-card";

    const favoriteButton = document.createElement("button");
    favoriteButton.type = "button";
    favoriteButton.className = "recipe-card-favorite";
    const isFavorite = recipePreferences.favorites.includes(recipe.id);
    favoriteButton.textContent = isFavorite ? "★" : "☆";
    favoriteButton.classList.toggle("is-favorite", isFavorite);
    favoriteButton.setAttribute("aria-label", `${isFavorite ? "Remove" : "Add"} ${recipe.name} ${isFavorite ? "from" : "to"} favorites`);
    favoriteButton.setAttribute("aria-pressed", String(isFavorite));
    favoriteButton.addEventListener("click", () => {
      const favoriteIndex = recipePreferences.favorites.indexOf(recipe.id);
      if (favoriteIndex >= 0) {
        recipePreferences.favorites.splice(favoriteIndex, 1);
      } else {
        recipePreferences.favorites.push(recipe.id);
      }
      const isFavoriteNow = recipePreferences.favorites.includes(recipe.id);
      favoriteButton.textContent = isFavoriteNow ? "★" : "☆";
      favoriteButton.classList.toggle("is-favorite", isFavoriteNow);
      favoriteButton.setAttribute(
        "aria-label",
        `${isFavoriteNow ? "Remove" : "Add"} ${recipe.name} ${isFavoriteNow ? "from" : "to"} favorites`
      );
      favoriteButton.setAttribute("aria-pressed", String(isFavoriteNow));
      if (recipeFilters.favorites) {
        renderRecipes();
      }
    });

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "recipe-card-open";
    openButton.addEventListener("click", () => showRecipeDetail(recipe.id));

    const content = document.createElement("span");
    content.className = "recipe-card-content";
    const name = document.createElement("strong");
    name.textContent = recipe.name;
    const cue = document.createElement("span");
    cue.className = "inv-row-cue";
    cue.setAttribute("aria-hidden", "true");
    cue.textContent = " ›";
    name.append(cue);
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

    openButton.append(content, status);
    card.append(openButton, favoriteButton);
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
  document.getElementById("recipePreferences").hidden = true;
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
  let allergyBanner;
  if (allergy) {
    allergyBanner = document.createElement("div");
    allergyBanner.className = "recipe-allergy-banner";
    allergyBanner.textContent = `⚠ Contains ${allergy} — on your allergy list`;
  }

  const allergenLabels = [
    ["gluten-free", "Gluten-free"],
    ["dairy-free", "Dairy-free"]
  ]
    .filter(([tag]) => recipe.tags.includes(tag))
    .map(([, label]) => label);
  if (!recipe.allergens.includes("nuts")) {
    allergenLabels.push("Nut-free");
  }
  const dietLabels = [
    ["vegetarian", "Vegetarian"],
    ["spicy", "Spicy"]
  ]
    .filter(([tag]) => recipe.tags.includes(tag))
    .map(([, label]) => label);

  const dietaryInfo = document.createElement("section");
  dietaryInfo.className = "recipe-dietary-info";
  const dietaryHeading = document.createElement("h4");
  dietaryHeading.textContent = "Allergy & diet information";
  const allergensLine = document.createElement("p");
  const allergensLabel = document.createElement("strong");
  allergensLabel.textContent = "Allergens: ";
  allergensLine.append(
    allergensLabel,
    document.createTextNode(allergenLabels.length ? allergenLabels.join(", ") : "None listed")
  );
  const dietLine = document.createElement("p");
  const dietLabel = document.createElement("strong");
  dietLabel.textContent = "Diet: ";
  dietLine.append(
    dietLabel,
    document.createTextNode(dietLabels.length ? dietLabels.join(", ") : "None listed")
  );
  dietaryInfo.append(dietaryHeading, allergensLine, dietLine);

  const columns = document.createElement("div");
  columns.className = "recipe-detail-columns";
  const ingredientsSection = document.createElement("section");
  const ingredientsHeading = document.createElement("h4");
  ingredientsHeading.textContent = "Ingredients";
  const ingredients = document.createElement("ul");
  const statusItems = recipeInventoryStatus(recipe);
  const ingredientRows = [];
  statusItems.forEach((ingredient) => {
    const item = document.createElement("li");
    ingredientRows.push(item);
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

  const missingAction = document.createElement("div");
  missingAction.className = "missing-recipe-action";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "btn-add";
  const undoButton = document.createElement("button");
  undoButton.type = "button";
  undoButton.className = "undo-shopping-addition";
  undoButton.textContent = "Undo";
  undoButton.setAttribute("aria-label", "Undo adding ingredients to Shopping List");
  undoButton.hidden = true;
  const result = document.createElement("span");
  result.setAttribute("aria-live", "polite");
  let lastShoppingListAddition = [];

  function refreshIngredientStatuses() {
    result.textContent = "";
    const currentStatusItems = recipeInventoryStatus(recipe);
    currentStatusItems.forEach((ingredient, index) => {
      const item = ingredientRows[index];
      item.className = ingredient.have
        ? "ingredient-have"
        : ingredient.inShoppingList
          ? "ingredient-on-shopping-list"
          : "ingredient-missing";

      const unit = unitLabel(ingredient.unit);
      if (ingredient.have) {
        item.textContent = `✓ ${formatQuantity(ingredient.qty)} ${unit} ${ingredient.name}`;
      } else if (ingredient.inShoppingList) {
        item.textContent = `🛒 ${formatQuantity(ingredient.qty)} ${unit} ${ingredient.name}`;
      } else {
        item.textContent = `✗ ${formatQuantity(ingredient.qty)} ${unit} ${ingredient.name}`;
      }
    });

    const missingFromInventory = currentStatusItems.some((ingredient) => !ingredient.have);
    const missingToAdd = currentStatusItems.some((ingredient) => ingredient.missingQty > 0);
    addButton.disabled = !missingToAdd;
    addButton.textContent = missingToAdd
      ? "Add missing to Shopping List"
      : missingFromInventory
        ? "Missing ingredients in Shopping List"
        : "You have everything";
  }

  refreshOpenRecipeIngredients = refreshIngredientStatuses;
  addButton.addEventListener("click", () => {
    lastShoppingListAddition = addMissingIngredients(recipe.ingredients);
    refreshIngredientStatuses();
    undoButton.hidden = lastShoppingListAddition.length === 0;
    result.textContent = lastShoppingListAddition.length
      ? `Added ${lastShoppingListAddition.length} ingredient${lastShoppingListAddition.length === 1 ? "" : "s"} to Shopping List`
      : "All missing quantities are already on the Shopping List";
  });
  undoButton.addEventListener("click", () => {
    undoShoppingListAddition(lastShoppingListAddition);
    lastShoppingListAddition = [];
    undoButton.hidden = true;
    refreshIngredientStatuses();
    result.textContent = "The added quantities were undone.";
  });
  missingAction.append(addButton, undoButton, result);
  refreshIngredientStatuses();
  ingredientsSection.append(missingAction);

  /*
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
    const existingMeal = mealPlans[selectedDay][selectedMeal];

    const applySchedule = () => {
      mealPlans[selectedDay][selectedMeal] = recipe.name;
      const freshStatusItems = recipeInventoryStatus(recipe);
      const missingNow = freshStatusItems.filter((ingredient) => !ingredient.have);
      if (missingNow.length > 0) {
        scheduleStatus.className = "recipe-schedule-status warning";
        scheduleStatus.textContent = `Scheduled for ${selectedDay} (${selectedMeal})! Missing ${missingNow.length} ingredients. `;
        const addMissingNowBtn = document.createElement("button");
        addMissingNowBtn.type = "button";
        addMissingNowBtn.className = "view-shopping-list";
        addMissingNowBtn.textContent = "Add missing to list";
        addMissingNowBtn.addEventListener("click", () => {
          addMissingIngredients(missingNow);
          scheduleStatus.className = "recipe-schedule-status success";
          scheduleStatus.textContent = `Scheduled for ${selectedDay} & ${missingNow.length} missing items added!`;
        });
        scheduleStatus.append(addMissingNowBtn);
      } else {
        scheduleStatus.className = "recipe-schedule-status success";
        scheduleStatus.textContent = `Scheduled for ${selectedDay} (${selectedMeal})! All ingredients in stock.`;
      }
      const dayButtons = document.querySelectorAll(".day-btn");
      const dayLabels = {
        Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed",
        Thursday: "Thu", Friday: "Fri", Saturday: "Sat", Sunday: "Sun"
      };
      const selectedDayBtn = Array.from(dayButtons).find(
        (button) => button.textContent.trim() === dayLabels[selectedDay]
      );
      if (selectedDayBtn) {
        showDay(selectedDay, selectedDayBtn);
      }
    };

    if (existingMeal && existingMeal !== recipe.name) {
      scheduleStatus.className = "recipe-schedule-status warning";
      scheduleStatus.textContent = `${selectedDay} ${selectedMeal} has "${existingMeal}". `;
      const confirmOverwrite = document.createElement("button");
      confirmOverwrite.type = "button";
      confirmOverwrite.className = "view-shopping-list";
      confirmOverwrite.textContent = "Overwrite";
      confirmOverwrite.addEventListener("click", applySchedule);
      scheduleStatus.append(confirmOverwrite);
    } else {
      applySchedule();
    }
  });

  scheduleControls.append(daySelect, mealSelect, scheduleBtn);
  scheduleBox.append(scheduleControls, scheduleStatus);
  */

  const detailBody = document.createElement("div");
  detailBody.className = "recipe-detail-body";
  if (allergyBanner) {
    detailBody.append(allergyBanner);
  }
  const ingredientLegend = document.createElement("div");
  ingredientLegend.className = "recipe-ingredient-legend";
  ingredientLegend.setAttribute("role", "group");
  ingredientLegend.setAttribute("aria-label", "Ingredient status legend");
  [
    ["✓", "In inventory", "ingredient-have"],
    ["✗", "Missing", "ingredient-missing"],
    ["🛒", "In Shopping List", "ingredient-on-shopping-list"]
  ].forEach(([symbol, label, statusClass]) => {
    const entry = document.createElement("span");
    const icon = document.createElement("span");
    icon.className = statusClass;
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = symbol;
    entry.append(icon, document.createTextNode(` ${label}`));
    ingredientLegend.append(entry);
  });
  detailBody.append(dietaryInfo, columns, ingredientLegend);
  detail.append(topBar, detailBody);
}

function showRecipeList() {
  refreshOpenRecipeIngredients = null;
  document.getElementById("recipeDetail").hidden = true;
  document.getElementById("recipeList").hidden = false;
  document.querySelector(".recipe-header").hidden = false;
  document.getElementById("recipeFilters").hidden = false;
  document.getElementById("hiddenRecipeMessage").hidden = false;
  filterRecipes();
}

function addMissingIngredients(missingIngredients) {
  const changes = [];
  missingIngredients.forEach((ingredient) => {
    const quantityToAdd = recipeIngredientStatus(ingredient).missingQty;
    if (quantityToAdd <= 0) {
      return;
    }
    const existing = Array.from(document.querySelectorAll("#shoppingList .shopping-item"))
      .find((item) =>
        normalizedName(item.querySelector(".shopping-item-info strong").textContent) ===
          normalizedName(ingredient.name) &&
        item.dataset.unit === ingredient.unit
      );
    if (existing) {
      const currentQty = Number(existing.dataset.qty);
      const nextQty = Number((currentQty + quantityToAdd).toFixed(2));
      existing.dataset.qty = nextQty;
      const unit = existing.dataset.unit;
      const step = UNIT_STEPS[unit] ?? 1;
      existing.querySelector(".quantity-stepper").replaceWith(
        createShoppingStepper(existing, nextQty, unit, step)
      );
      changes.push({ item: existing, previousQty: currentQty, quantityAdded: quantityToAdd });
    } else {
      const item = createShoppingItem(ingredient.name, quantityToAdd, ingredient.unit);
      document.getElementById("shoppingList").prepend(item);
      changes.push({ item, previousQty: 0, quantityAdded: quantityToAdd });
    }
  });
  updateShoppingProgress();
  applyShoppingFilter();
  return changes;
}

function undoShoppingListAddition(changes) {
  [...changes].reverse().forEach(({ item, previousQty, quantityAdded }) => {
    if (!item.isConnected) {
      return;
    }

    const currentQty = Number(item.dataset.qty);
    const nextQty = Math.max(
      previousQty,
      Number((currentQty - quantityAdded).toFixed(2))
    );
    if (nextQty <= 0) {
      item.remove();
      return;
    }
    if (nextQty === currentQty) {
      return;
    }

    item.dataset.qty = nextQty;
    const unit = item.dataset.unit;
    const step = UNIT_STEPS[unit] ?? 1;
    item.querySelector(".quantity-stepper").replaceWith(
      createShoppingStepper(item, nextQty, unit, step)
    );
  });
  updateShoppingProgress();
  applyShoppingFilter();
}

syncAllergyRecipeFilters();
renderRecipeFilters();
renderRecipes();

// --- Simulated Mobile On-Screen Keyboard ---
let activeTextInput = null;

document.addEventListener("focusin", (event) => {
  const target = event.target;
  if (target.matches('input[type="text"], input:not([type])')) {
    activeTextInput = target;
    const kb = document.getElementById("virtualKeyboard");
    const label = document.getElementById("vkTargetLabel");
    if (kb && label) {
      label.textContent = `Editing: ${target.placeholder || target.name || "Text"}`;
      kb.hidden = false;
    }
  }
});

function hideVirtualKeyboard() {
  const kb = document.getElementById("virtualKeyboard");
  if (kb) kb.hidden = true;
  activeTextInput = null;
}

document.querySelectorAll("#virtualKeyboard [data-key]").forEach((keyBtn) => {
  keyBtn.addEventListener("mousedown", (event) => {
    event.preventDefault();
    if (!activeTextInput) return;
    const key = keyBtn.dataset.key;
    if (key === "BACKSPACE") {
      activeTextInput.value = activeTextInput.value.slice(0, -1);
    } else {
      activeTextInput.value += key;
    }
    activeTextInput.dispatchEvent(new Event("input", { bubbles: true }));
    activeTextInput.dispatchEvent(new Event("keyup", { bubbles: true }));
  });
});