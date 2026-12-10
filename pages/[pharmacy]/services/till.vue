<template>
  <div class="till-page">
    <header class="page-header">
      <TillMobileTopBar
        v-if="isMobile"
        class="mobile-top"
        title="POS"
        :subtitle="pharmacy?.name"
        :sync-label="syncLabel"
        :sync-state="syncState"
        :busy="loading"
        @sync="refreshCatalog(false)"
      />
      <div v-else class="header-top">
        <div class="brand-lockup">
          <img src="~/assets/images/rigellogo.png" alt="RigelOS" class="rigel-logo" />
          <span class="brand-divider" aria-hidden="true"></span>
          <h1>POS</h1>
        </div>
        <button
          type="button"
          class="sync-status"
          :class="{ 'is-error': catalogError, 'is-warn': !catalogError && tillNotSetUp }"
          :disabled="loading"
          :title="loading ? 'Syncing catalog…' : 'Refresh synced RigelOS catalog'"
          @click="refreshCatalog(false)"
        >
          <span class="sync-dot" aria-hidden="true"></span>
          {{ loading ? 'Syncing…' : (catalogError ? 'Sync issue · Retry' : tillNotSetUp ? 'Not set up · Retry' : `Synced ${shortTime(catalog?.synced_at)}`) }}
        </button>
      </div>
      <!-- Mobile: the pill switch. Desktop keeps its own nav below. -->
      <TillMobileViewNav
        v-if="isMobile"
        :view="view"
        :count="draft.lines.length"
        @select="selectView"
      />
      <nav v-else aria-label="Till views" class="segmented-nav">
        <button :aria-current="view === 'sale' ? 'page' : undefined" @click="view = 'sale'">
          New sale<span v-if="draft.lines.length" class="count-badge">{{ draft.lines.length }}</span>
        </button>
        <button :aria-current="view === 'history' ? 'page' : undefined" @click="view = 'history'; loadHistory()">
          Sale history
        </button>
      </nav>
      <p v-if="view === 'sale' && !isMobile" class="shortcut-hint" aria-hidden="true">
        <kbd>Enter</kbd> add · <kbd>↑</kbd><kbd>↓</kbd> pick · <kbd>F10</kbd> pay · <kbd>Alt</kbd>+<kbd>C</kbd> credit ·
        <kbd>Alt</kbd>+<kbd>I</kbd> insurance · <kbd>Alt</kbd>+<kbd>Q</kbd> search · <kbd>Esc</kbd> back
      </p>
    </header>

    <!-- On a phone this is the only part that scrolls; the header and cart bar stay put. -->
    <div class="till-body">
    <p v-if="!allowed" role="alert" class="banner banner-error">
      Your signed-in staff identity does not have Till access.
    </p>

    <template v-else>
      <section v-if="tillNotSetUp" role="alert" class="banner banner-warn not-set-up">
        <strong>POS isn't set up for this pharmacy yet</strong>
        <p>RigelOS hasn't sent its Till data (units, batches, insurance payers) here, so sales can't be completed. Once the pharmacy computer running RigelOS syncs while online, tap Retry at the top.</p>
      </section>
      <!-- Toasts float over the page and clear themselves; hovering holds them. -->
      <div class="toast-stack">
        <Transition name="toast">
          <p
            v-if="error"
            role="alert"
            class="toast banner-error"
            @mouseenter="holdToast('error')"
            @mouseleave="scheduleToast('error')"
          >
            <span>{{ error }}</span>
            <button type="button" class="banner-close" aria-label="Dismiss error" @click="error = ''">×</button>
          </p>
        </Transition>
        <Transition name="toast">
          <p
            v-if="notice"
            role="status"
            class="toast banner-notice"
            @mouseenter="holdToast('notice')"
            @mouseleave="scheduleToast('notice')"
          >
            <span>{{ notice }}</span>
            <button type="button" class="banner-close" aria-label="Dismiss notice" @click="notice = ''">×</button>
          </p>
        </Transition>
      </div>

      <section v-if="draft.pending" class="pending banner banner-warn" aria-labelledby="pending-heading">
        <h2 id="pending-heading">Checkout awaiting confirmation</h2>
        <p>Do not charge again or start a replacement sale. Your original checkout is saved and cannot be edited.</p>
        <p class="request-id">Request: {{ draft.pending.request_id }}</p>
        <div class="actions">
          <button :disabled="busy" @click="checkRequest">Check sale status</button>
          <button class="primary" :disabled="busy" @click="checkout">Retry same checkout</button>
        </div>
      </section>

      <div v-show="view === 'sale'" class="sale-workspace">
        <!-- UNIFIED POS WORKSPACE: CART + INLINE SEARCH -->
        <section class="pane-card pos-card" aria-labelledby="cart-heading">
          <!-- STEP 1: UNIFIED SALE (SEARCH + CUSTOMER + CART) -->
          <div v-show="cartStep === 'items'">
            <div class="section-heading">
              <h2 id="cart-heading" tabindex="-1">Current sale</h2>
              <component :is="Btn" v-bind="bp()" type="button" class="ghost-btn" :disabled="locked || !draft.lines.length" @click="reset">
                Clear
              </component>
            </div>

            <TillMobileSaleType
              v-if="isMobile"
              :value="draft.paymentType"
              :locked="locked"
              :types="saleTypes"
              @select="setSaleType"
            />
            <div v-else class="sale-type-toggle" role="radiogroup" aria-label="Sale type">
              <button
                v-for="type in saleTypes"
                :key="type.value"
                type="button"
                role="radio"
                :aria-checked="draft.paymentType === type.value"
                :class="{ 'is-active': draft.paymentType === type.value }"
                :disabled="locked || type.disabled"
                :title="type.hint"
                @click="setSaleType(type.value)"
              >
                {{ type.label }}<kbd v-if="type.key">{{ type.key }}</kbd>
              </button>
            </div>

            <!-- Slim Customer Strip -->
            <fieldset :disabled="locked" class="customer-strip">
              <legend class="sr-only">Customer and sale type</legend>
              <div class="customer-summary-row">
                <div class="customer-identity">
                  <span class="customer-label">Customer</span>
                  <strong>{{ selectedCustomer ? `${selectedCustomer.fname} ${selectedCustomer.lname}` : (draft.customerId ? `Customer ${draft.customerId}` : 'Walk-in customer') }}</strong>
                  <span v-if="draft.customerId" class="muted">
                    Wallet: {{ walletBalance }}
                    <template v-if="Number(selectedCustomer?.sdiscount)"> · {{ selectedCustomer?.sdiscount }}% off</template>
                  </span>
                </div>
                <component :is="Btn" v-bind="bp()" type="button" class="ghost-btn" @click="customerPanelOpen = !customerPanelOpen">
                  {{ customerPanelOpen ? 'Done' : 'Change' }}
                </component>
              </div>

              <!-- Mobile: the customer picker is a glass bottom sheet; desktop keeps it inline. -->
              <component :is="Sheet" v-bind="sheetProps(customerPanelOpen, 'Customer', () => { customerPanelOpen = false })">
              <div v-if="customerPanelOpen" class="customer-drawer">
                <form class="search-bar" @submit.prevent="searchCustomers">
                  <label class="search-input-wrap">
                    <span class="sr-only">Find local customer</span>
                    <input
                      :value="customerQuery"
                      type="search"
                      inputmode="search"
                      enterkeyhint="search"
                      placeholder="Type 2+ chars (name or phone)…"
                      autocomplete="off"
                      autocapitalize="off"
                      autocorrect="off"
                      spellcheck="false"
                      @input="onCustomerQueryInput"
                    />
                  </label>
                  <span v-if="customerLoading" class="muted">Searching…</span>
                </form>
                <p v-if="customerError" role="alert" class="inline-error">{{ customerError }}</p>
                <div class="customer-quick-list">
                  <button
                    type="button"
                    class="customer-option"
                    :class="{ 'is-selected': draft.customerId === null }"
                    @click="pickCustomer(null)"
                  >
                    <span>Walk-in customer</span>
                    <span class="muted">No account</span>
                  </button>
                  <button
                    v-for="customer in customers"
                    :key="customer.id"
                    type="button"
                    class="customer-option"
                    :class="{ 'is-selected': draft.customerId === String(customer.id) }"
                    @click="pickCustomer(String(customer.id))"
                  >
                    <span>{{ customer.fname }} {{ customer.lname }} <small v-if="customer.tel">{{ customer.tel }}</small></span>
                    <span class="muted">
                      {{ customer.wallet_balance_pesewas != null ? formatMoney(customer.wallet_balance_pesewas) : 'No wallet' }}
                      <template v-if="customer.credit_balance_synced"> · Credit OK</template>
                    </span>
                  </button>
                </div>
                <label class="sr-only">
                  Select customer
                  <select v-model="draft.customerId" @change="chooseCustomer">
                    <option :value="null">Walk-in customer</option>
                    <option
                      v-if="draft.customerId && !customers.some(customer => String(customer.id) === draft.customerId)"
                      :value="draft.customerId"
                    >
                      Saved customer {{ draft.customerId }}
                    </option>
                    <option v-for="customer in customers" :key="customer.id" :value="String(customer.id)">
                      {{ customer.fname }} {{ customer.lname }} {{ customer.tel }}
                    </option>
                  </select>
                </label>
                <p v-if="draft.customerId" class="muted">Pharmacy wallet only.</p>
              </div>
              </component>

              <p v-if="draft.customerId && selectedCustomer?.credit_balance_synced !== true" class="inline-warn">
                Credit unavailable (sync needed).
              </p>
            </fieldset>

            <!-- Inline Product Search (Right on the Cart!) -->
            <div class="pos-search-block">
              <form class="search-bar" @submit.prevent="onSearchEnter">
                <label class="search-input-wrap">
                  <span class="sr-only">Search catalog</span>
                  <input
                    id="till-product-search"
                    :value="query"
                    type="search"
                    inputmode="search"
                    enterkeyhint="search"
                    :placeholder="isMobile ? 'Search products or scan barcode' : 'Scan barcode or type 2+ chars, Enter to add'"
                    autocomplete="off"
                    autocapitalize="off"
                    autocorrect="off"
                    spellcheck="false"
                    @input="onQueryInput"
                    @keydown.down.prevent="moveHighlight(1)"
                    @keydown.up.prevent="moveHighlight(-1)"
                    @keydown.esc.prevent="clearSearch"
                  />
                </label>
                <button v-if="query" type="button" class="ghost-btn" @click="clearSearch">Clear</button>
              </form>

              <p v-if="catalogError" role="alert" class="banner banner-error">
                Catalog not refreshed: {{ catalogError }}
              </p>

              <!-- Live Search Results Dropdown -->
              <div v-if="hasSearched" class="search-dropdown">
                <p v-if="!catalog && loading" role="status" class="muted">Searching catalog…</p>
                <p v-else-if="catalog && !catalog.products.length" class="muted">No matching products.</p>
                <div v-else class="search-results">
                  <article
                    v-for="(product, resultIndex) in catalog?.products"
                    :key="product.id"
                    class="result-row"
                    :class="{ 'is-unavailable': !sellable(product), 'is-highlighted': resultIndex === highlightIndex }"
                    @mouseenter="highlightIndex = resultIndex"
                  >
                    <div class="result-info">
                      <div class="result-title-row">
                        <h3>{{ product.product_description }}</h3>
                        <span v-if="qtyInCart(product.id)" class="in-cart-pill">{{ qtyInCart(product.id) }} in cart</span>
                      </div>
                      <p class="muted">
                        <strong class="result-price">{{ price(product.selling_price) }}</strong> / {{ product.unit || 'base unit' }}
                        · {{ formatQty(product.stock_qty) }} in stock
                        <span v-if="product.product_expiry"> · Exp {{ shortDate(product.product_expiry) }}</span>
                      </p>
                      <p v-if="product.has_multi_expiry_date && !product.batches?.length" class="inline-error">
                        Batch sync required.
                      </p>
                    </div>
                    <component
                      :is="Btn"
                      v-bind="bp(qtyInCart(product.id) ? 'glass' : 'filled')"
                      type="button"
                      class="add-pill"
                      :disabled="locked || !sellable(product)"
                      :aria-label="`Add ${product.product_description}`"
                      @click="selectProduct(product)"
                    >
                      {{ qtyInCart(product.id) ? '+1' : '+ Add' }}
                    </component>
                  </article>
                </div>
                <button
                  v-if="catalog && catalog.products.length >= offset + 40"
                  type="button"
                  class="load-more-btn"
                  :disabled="loading"
                  @click="refreshCatalog(true)"
                >
                  Load more products
                </button>
              </div>
            </div>

            <!-- Compact Product Action Card (shown when a product is tapped) -->
            <component :is="Sheet" v-bind="sheetProps(!!activeLine, activeLine?.product.product_description ?? '', () => { activeLineKey = null })">
            <article v-if="activeLine" class="compact-product-card" aria-label="Selected product">
              <div class="compact-card-head">
                <div>
                  <h3>{{ activeLine.product.product_description }}</h3>
                  <p class="muted">
                    {{ price(activeLine.product.selling_price) }} / {{ activeLine.product.unit || 'base unit' }}
                    · {{ formatQty(activeLine.product.stock_qty) }} in stock
                  </p>
                </div>
                <button type="button" class="icon-close" aria-label="Close product card" @click="activeLineKey = null">
                  ×
                </button>
              </div>

              <div class="compact-controls">
                <TillMobileQty
                  v-if="isMobile"
                  v-model="activeLine.quantity"
                  input-id="till-active-qty"
                  :label="`Quantity for ${activeLine.product.product_description}`"
                  :disabled="locked"
                  @step="stepQty(activeLine, $event)"
                  @enter="focusSearch"
                />
                <div v-else class="stepper">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    :disabled="locked"
                    @click="stepQty(activeLine, -1)"
                  >−</button>
                  <label class="stepper-input">
                    <span class="sr-only">Quantity for {{ activeLine.product.product_description }}</span>
                    <input
                      id="till-active-qty"
                      v-model="activeLine.quantity"
                      type="text"
                      inputmode="decimal"
                      :disabled="locked"
                      @keydown.enter.prevent="focusSearch"
                    />
                  </label>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    :disabled="locked"
                    @click="stepQty(activeLine, 1)"
                  >+</button>
                </div>

                <label class="unit-select">
                  <span class="sr-only">Unit</span>
                  <select v-model="activeLine.unitId" :disabled="locked">
                    <option value="">{{ activeLine.product.unit || 'Base unit' }}</option>
                    <option v-for="unit in activeLine.product.units" :key="unit.id" :value="String(unit.id)">
                      {{ unit.name }} (×{{ unit.conversion_factor }})
                    </option>
                  </select>
                </label>
              </div>

              <div class="compact-meta">
                <span>{{ baseUnits(activeLine) }} base units</span>
                <strong>{{ linePrice(activeLine) }}</strong>
              </div>

              <div v-if="draft.paymentType === 4" class="field-grid dosage-grid">
                <label>Dosage<input v-model="activeLine.dosage" type="text" inputmode="decimal" placeholder="0" :disabled="locked" /></label>
                <label>Frequency<input v-model="activeLine.frequency" type="text" inputmode="decimal" placeholder="0" :disabled="locked" /></label>
                <label>Days<input v-model="activeLine.days" type="text" inputmode="decimal" placeholder="0" :disabled="locked" /></label>
              </div>

              <div v-if="activeLine.batches.length" class="compact-batches">
                <div class="batch-head">
                  <p class="field-caption">Batch allocation (base units)</p>
                  <button type="button" class="link-btn" :disabled="locked" @click="autoAllocateBatches(activeLine, true)">
                    Auto-fill FEFO
                  </button>
                </div>
                <div class="batch-list">
                  <label v-for="batch in activeLine.batches" :key="batch.stockid" class="batch-row">
                    <span>
                      {{ batchLabel(activeLine, batch.stockid) }}
                      <em v-if="batchPromoLabel(activeLine, batch.stockid)" class="promo-tag">
                        {{ batchPromoLabel(activeLine, batch.stockid) }}
                      </em>
                    </span>
                    <input
                      v-model="batch.quantity"
                      type="text"
                      inputmode="decimal"
                      placeholder="0"
                      :disabled="locked"
                      @input="manualBatches[activeLine.key] = true"
                    />
                  </label>
                </div>
              </div>

              <div class="compact-card-actions">
                <button type="button" class="danger-link" :disabled="locked" @click="removeLine(activeLine.key)">
                  Remove
                </button>
                <component :is="Btn" v-bind="bp('filled')" type="button" class="primary" @click="activeLineKey = null">
                  Done
                </component>
              </div>
            </article>
            </component>

            <!-- Insurance Details (only when Sale Type = Insurance) -->
            <fieldset v-if="draft.paymentType === 4" :disabled="locked" class="flat-section">
              <legend class="section-caption">Insurance details</legend>
              <label>
                Payer
                <select v-model="draft.payerId">
                  <option value="">Select synced payer</option>
                  <option v-for="payer in catalog?.insurance_payers" :key="payer.id" :value="String(payer.id)">
                    {{ payer.name }}
                  </option>
                </select>
              </label>
              <label>
                Member / insurance number
                <input v-model="draft.membership" autocomplete="off" />
              </label>
              <div class="field-grid">
                <label>Hospital (optional)<input v-model="draft.hospital" /></label>
                <label>Doctor (optional)<input v-model="draft.doctor" /></label>
                <label>Visit date (optional)<input v-model="draft.visitDate" type="date" /></label>
              </div>
            </fieldset>

            <!-- Empty Cart -->
            <div v-if="!draft.lines.length && !hasSearched && isMobile" class="empty-state" role="status">
              <span class="empty-state-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              </span>
              <h3>No items in this sale</h3>
              <p>Search for a product by name, or scan a barcode, to add it here.</p>
            </div>
            <p v-else-if="!draft.lines.length && !hasSearched" class="empty-cart-note">
              Type a product name or SKU above to add items.
            </p>

            <!-- Clean Cart Lines -->
            <div v-else-if="draft.lines.length" class="cart-lines">
              <fieldset
                v-for="(line, index) in draft.lines"
                v-show="line.key !== activeLineKey"
                :key="line.key"
                :disabled="locked"
                class="cart-line"
              >
                <legend class="sr-only">{{ line.product.product_description }}</legend>
                <div class="cart-line-top">
                  <div class="cart-line-title">
                    <strong>{{ line.product.product_description }}</strong>
                    <span class="muted">
                      {{ baseUnits(line) }} base units
                      <template v-if="line.batches.some(b => Number(b.quantity) > 0)"> · Batches set</template>
                    </span>
                  </div>
                  <div class="cart-line-side">
                    <strong class="line-total">{{ linePrice(line) }}</strong>
                    <button
                      type="button"
                      class="line-remove"
                      :aria-label="`Remove ${line.product.product_description}`"
                      @click="removeLine(line.key)"
                    >
                      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
                    </button>
                  </div>
                </div>

                <div class="cart-line-controls">
                  <TillMobileQty
                    v-if="isMobile"
                    v-model="line.quantity"
                    :label="`Quantity for ${line.product.product_description}`"
                    @step="stepQty(line, $event)"
                  />
                  <div v-else class="stepper">
                    <button type="button" aria-label="Decrease quantity" @click="stepQty(line, -1)">−</button>
                    <label class="stepper-input">
                      <span class="sr-only">Quantity for {{ line.product.product_description }}</span>
                      <input v-model="line.quantity" type="text" inputmode="decimal" />
                    </label>
                    <button type="button" aria-label="Increase quantity" @click="stepQty(line, 1)">+</button>
                  </div>
                  <component :is="Btn" v-bind="bp()" type="button" class="ghost-btn" @click="toggleLineDetails(line.key)">
                    {{ expandedLines[line.key] ? 'Hide details' : 'Unit / batches' }}
                  </component>
                </div>

                <div v-if="draft.paymentType === 4" class="field-grid dosage-grid">
                  <label>Dosage<input v-model="line.dosage" type="text" inputmode="decimal" placeholder="0" /></label>
                  <label>Frequency<input v-model="line.frequency" type="text" inputmode="decimal" placeholder="0" /></label>
                  <label>Days<input v-model="line.days" type="text" inputmode="decimal" placeholder="0" /></label>
                </div>

                <div v-if="expandedLines[line.key]" class="line-details-drawer">
                  <div class="field-grid">
                    <label>
                      Unit
                      <select v-model="line.unitId">
                        <option value="">{{ line.product.unit || 'Base unit' }}</option>
                        <option v-for="unit in line.product.units" :key="unit.id" :value="String(unit.id)">
                          {{ unit.name }} (×{{ unit.conversion_factor }})
                        </option>
                      </select>
                    </label>
                    <label v-if="catalog?.permissions.price_override">
                      Base price (GH₵)
                      <input v-model="line.price" type="text" inputmode="decimal" />
                    </label>
                    <label v-if="catalog?.permissions.discounts && line.product.allow_discount !== false">
                      Line discount (%)
                      <input v-model="line.discount" type="text" inputmode="decimal" />
                    </label>
                  </div>

                  <fieldset v-if="line.batches.length" class="batch-section">
                    <legend>Batch allocation (base units)</legend>
                    <label v-for="batch in line.batches" :key="batch.stockid">
                      {{ batchLabel(line, batch.stockid) }}
                      <input v-model="batch.quantity" type="text" inputmode="decimal" placeholder="0" />
                    </label>
                  </fieldset>

                  <button
                    type="button"
                    class="danger-link"
                    :aria-label="`Remove ${line.product.product_description}`"
                    @click="draft.lines.splice(index, 1)"
                  >
                    Remove item
                  </button>
                </div>
              </fieldset>
            </div>

            <footer class="checkout-bar">
              <div>
                <span class="muted">Estimated total</span>
                <strong>{{ total === null ? 'Check inputs' : formatMoney(total) }}</strong>
              </div>
              <button
                type="button"
                class="primary"
                :disabled="!draft.lines.length || total === null || tillNotSetUp"
                @click="goToPay"
              >
                Proceed to pay →
              </button>
            </footer>
          </div>

          <!-- STEP 2: PAYMENT & CONFIRM -->
          <div v-show="cartStep === 'pay'">
            <div class="section-heading">
              <component :is="Btn" v-bind="bp()" type="button" class="ghost-btn" @click="cartStep = 'items'">
                ← Back to cart ({{ draft.lines.length }})
              </component>
              <span class="muted">{{ selectedCustomer ? `${selectedCustomer.fname} ${selectedCustomer.lname}` : 'Walk-in' }}</span>
            </div>

            <div class="pay-summary-hero">
              <div class="pay-summary-main">
                <span class="muted">Total due (tax included)</span>
                <strong>{{ total === null ? 'Check inputs' : formatMoney(total) }}</strong>
              </div>
              <div class="pay-summary-right">
                <button
                  v-if="catalog?.permissions.discounts"
                  type="button"
                  class="link-btn"
                  @click="discountOpen = !discountOpen"
                >
                  {{ Number(draft.discount) > 0 ? `Discount: -GH₵${draft.discount}` : (discountOpen ? 'Close discount' : '+ Discount') }}
                </button>
                <div v-if="remainingDue !== null && remainingDue > 0 && draft.payments.length > 0" class="pay-mode-note">
                  <span>{{ draft.paymentType === 1 ? 'Remaining' : `${saleTypeLabel} balance` }}</span>
                  <strong>{{ formatMoney(remainingDue) }}</strong>
                </div>
              </div>
            </div>

            <div v-if="catalog?.permissions.discounts && discountOpen" class="inline-discount-bar">
              <span>Sale discount (GH₵)</span>
              <input v-model="draft.discount" type="text" inputmode="decimal" placeholder="0.00" :disabled="locked" />
            </div>

            <p v-if="draft.paymentType !== 1" class="muted">
              {{ draft.paymentType === 3 ? 'Credit sale — upfront payment optional.' : 'Insurance sale — upfront copay optional.' }}
            </p>

            <fieldset :disabled="locked" class="flat-section">
              <legend class="sr-only">Payment</legend>
              <p v-if="Number(selectedCustomer?.sdiscount)" class="banner banner-notice">
                Customer discount: {{ selectedCustomer?.sdiscount }}% applied automatically.
              </p>

              <!-- Split payment pills (shown only when >1 payment or split locked) -->
              <div v-if="splitPayments.length" class="split-pills">
                <span v-for="entry in splitPayments" :key="entry.index" class="split-pill">
                  {{ methodFor(entry.payment.methodId)?.name || 'Method' }} · GH₵{{ entry.payment.amount }}
                  <button type="button" aria-label="Remove split" @click="removeSplit(entry.index)">×</button>
                </span>
              </div>

              <!-- One payment always covers the whole total, so its amount only shows while splitting. -->
              <div v-if="!showPayAmount && canStartSplit" class="split-start">
                <button type="button" class="ghost-btn" @click="startSplit">Split payment</button>
              </div>
              <div v-if="showPayAmount" class="amount-top-box">
                <label class="amount-top-label">
                  Amount on this method (GH₵)
                  <input
                    id="till-pay-amount"
                    v-model="activePaymentAmount"
                    type="text"
                    inputmode="decimal"
                    placeholder="0.00"
                    @input="syncActivePaymentAmount"
                  />
                </label>
                <button
                  v-if="canAddSplit"
                  type="button"
                  class="ghost-btn split-btn"
                  @click="lockCurrentAndSplit"
                >
                  Next method →
                </button>
                <button
                  v-if="splitting && draft.payments.length === 1"
                  type="button"
                  class="ghost-btn split-btn"
                  @click="cancelSplit"
                >
                  Cancel split
                </button>
                <button
                  v-if="draft.paymentType !== 1 && draft.payments.length === 1"
                  type="button"
                  class="ghost-btn split-btn"
                  @click="clearUpfrontPayment"
                >
                  No upfront payment
                </button>
              </div>

              <p v-if="activePayment && !activePayment.methodId" class="method-prompt" role="status">
                Choose a method for the remaining GH₵{{ activePayment.amount || '0.00' }}.
              </p>
              <!-- Payment Method Chips (tap to select, no dropdown/extra rows) -->
              <div v-if="catalog?.payment_methods.length" class="method-chips">
                <button
                  v-for="method in catalog.payment_methods"
                  :key="method.id"
                  type="button"
                  class="chip-btn"
                  :class="{ 'is-active': activePayment?.methodId === String(method.id) }"
                  :disabled="(method.is_wallet && (walletBalancePesewas == null || walletBalancePesewas <= 0)) || usedBySplit(String(method.id))"
                  @click="selectPaymentMethod(String(method.id))"
                >
                  {{ method.name }}
                </button>
              </div>
              <p v-if="catalog && !catalog.payment_methods.length" class="inline-error">No payment methods synced.</p>

              <!-- Subtype / Reference ONLY if the selected method requires them -->
              <!-- A method with one option (MOMO → MOMO) picks it silently; only a real choice is shown. -->
              <div v-if="activePayment && hasMethodExtras(activePayment)" class="method-extras">
                <div v-if="(methodFor(activePayment.methodId)?.subtypes?.length || 0) > 1" class="subtype-chips" role="group" :aria-label="`${methodFor(activePayment.methodId)?.name} option`">
                  <button
                    v-for="subtype in methodFor(activePayment.methodId)?.subtypes"
                    :key="subtype.id"
                    type="button"
                    class="chip-btn chip-sm"
                    :class="{ 'is-active': activePayment.subtypeId === String(subtype.id) }"
                    :aria-pressed="activePayment.subtypeId === String(subtype.id)"
                    @click="activePayment.subtypeId = String(subtype.id)"
                  >
                    {{ subtype.description }}
                  </button>
                </div>
                <label v-if="methodFor(activePayment.methodId)?.requires_reference">
                  Reference
                  <input v-model="activePayment.reference" autocomplete="off" />
                </label>
                <label v-if="subtypeFor(activePayment.methodId, activePayment.subtypeId)?.allowf1">
                  {{ subtypeFor(activePayment.methodId, activePayment.subtypeId)?.field1 || 'Detail 1' }}
                  <input v-model="activePayment.field1" />
                </label>
                <label v-if="subtypeFor(activePayment.methodId, activePayment.subtypeId)?.allowf2">
                  {{ subtypeFor(activePayment.methodId, activePayment.subtypeId)?.field2 || 'Detail 2' }}
                  <input v-model="activePayment.field2" />
                </label>
                <label v-if="subtypeFor(activePayment.methodId, activePayment.subtypeId)?.allowf3">
                  {{ subtypeFor(activePayment.methodId, activePayment.subtypeId)?.field3 || 'Detail 3' }}
                  <input v-model="activePayment.field3" />
                </label>
              </div>

              <!-- Cash tendered helper: only once the cash part is settled (not mid-way through typing a split). -->
              <div v-if="showCashBox" class="pay-field-row cash-row">
                <label>
                  Cash received (GH₵)<template v-if="draft.payments.length > 1"> · cash part {{ formatMoney(cashAppliedPesewas) }}</template>
                  <input
                    id="till-cash-tendered"
                    v-model="draft.cashReceived"
                    type="text"
                    inputmode="decimal"
                    placeholder="Leave blank if exact"
                    @keydown.enter.prevent="goToReview"
                  />
                </label>
                <p class="change-readout" :class="{ 'is-short': cashGap.short || cashGap.invalid }" aria-live="polite">
                  <span>{{ cashGap.short ? 'Short by' : cashGap.invalid ? 'Check amount' : 'Change' }}</span>
                  <strong>{{ cashGap.invalid ? '—' : formatMoney(cashGap.amount) }}</strong>
                </p>
              </div>
            </fieldset>

            <footer class="checkout-bar">
              <div>
                <span class="muted">Amount due</span>
                <strong>{{ total === null ? 'Check inputs' : formatMoney(total) }}</strong>
              </div>
              <button class="primary" :disabled="locked || !catalog || tillNotSetUp || !draft.lines.length || total === null" @click="goToReview">
                Review sale →
              </button>
            </footer>
          </div>

          <!-- STEP 3: REVIEW — the receipt as it will be, confirmed before the sale is made -->
          <div v-if="cartStep === 'review' && review" class="review-step">
            <div class="section-heading">
              <component :is="Btn" v-bind="bp()" type="button" class="ghost-btn" :disabled="busy" @click="backToPay">← Back to payment</component>
              <span class="muted">Check before confirming</span>
            </div>

            <div class="review-receipt" aria-labelledby="review-heading">
              <div v-if="pharmacy" class="receipt-pharmacy">
                <strong>{{ pharmacy.name }}</strong>
                <span v-if="pharmacy.location">{{ pharmacy.location }}</span>
              </div>
              <h2 id="review-heading" tabindex="-1" class="review-title">Sale preview</h2>
              <p class="muted review-meta">
                {{ saleTypeLabel === 'Paid' ? 'Paid sale' : `${saleTypeLabel} sale` }} ·
                Customer: <strong>{{ selectedCustomer ? `${selectedCustomer.fname} ${selectedCustomer.lname}` : 'Walk-in' }}</strong>
              </p>

              <ul class="receipt-items">
                <li v-for="line in draft.lines" :key="line.key">
                  <span>
                    {{ line.product.product_description }}
                    <small class="muted">× {{ formatQty(line.quantity) }}{{ unitName(line) ? ` ${unitName(line)}` : '' }}</small>
                  </span>
                  <strong>{{ linePrice(line) }}</strong>
                </li>
              </ul>

              <dl class="totals">
                <div v-if="Number(draft.discount) > 0"><dt>Sale discount</dt><dd>-{{ formatMoney(moneyOrZero(draft.discount)) }}</dd></div>
                <div v-if="Number(selectedCustomer?.sdiscount)"><dt>Customer discount</dt><dd>{{ selectedCustomer?.sdiscount }}% applied</dd></div>
                <div class="totals-grand"><dt>Total (tax included)</dt><dd><strong>{{ formatMoney(review.total) }}</strong></dd></div>
              </dl>

              <ul class="review-payments">
                <li v-for="(payment, index) in review.payments" :key="index">
                  <span>{{ payment.label }}<small v-if="payment.detail" class="muted"> · {{ payment.detail }}</small></span>
                  <strong>{{ formatMoney(payment.amount) }}</strong>
                </li>
                <li v-if="review.balance > 0" class="is-balance">
                  <span>{{ saleTypeLabel }} balance</span>
                  <strong>{{ formatMoney(review.balance) }}</strong>
                </li>
              </ul>

              <dl v-if="review.tendered !== null" class="totals review-cash">
                <div><dt>Cash received</dt><dd>{{ formatMoney(review.tendered) }}</dd></div>
                <div class="totals-grand"><dt>Change</dt><dd><strong>{{ formatMoney(review.change) }}</strong></dd></div>
              </dl>
            </div>

            <footer class="checkout-bar">
              <div>
                <span class="muted">Amount due</span>
                <strong>{{ formatMoney(review.total) }}</strong>
              </div>
              <button id="till-confirm-sale" class="primary" :disabled="!canConfirm || tillNotSetUp" @click="confirmSale">
                {{ busy ? 'Confirming…' : 'Confirm sale' }}
              </button>
            </footer>
          </div>
        </section>
      </div>

      <!-- MOBILE PERSISTENT CART SUMMARY BAR -->
      <TillMobileCartBar
        v-if="view === 'sale' && isMobile"
        :count="draft.lines.length"
        :total="total === null ? 'Check cart inputs' : formatMoney(total)"
        :label="mobileAction.label"
        :disabled="mobileAction.disabled"
        :loading="mobileAction.loading"
        :tucked="!!activeLine || customerPanelOpen"
        @action="mobileAction.run"
      />
      <footer v-else-if="view === 'sale'" class="mobile-cart-summary" aria-label="Persistent cart summary">
        <div aria-live="polite">
          <span>{{ draft.lines.length }} item{{ draft.lines.length === 1 ? '' : 's' }} · Est. total</span>
          <strong>{{ total === null ? 'Check cart inputs' : formatMoney(total) }}</strong>
        </div>
        <button v-if="draft.pending" class="primary" :disabled="busy" @click="checkRequest">Check sale status</button>
        <button v-else-if="cartStep === 'items'" class="primary" :disabled="!draft.lines.length || total === null || tillNotSetUp" @click="goToPay">
          Proceed to pay →
        </button>
        <button v-else-if="cartStep === 'pay'" class="primary" :disabled="locked || !catalog || tillNotSetUp || !draft.lines.length || total === null" @click="goToReview">
          Review sale →
        </button>
        <button v-else class="primary" :disabled="!canConfirm || tillNotSetUp" @click="confirmSale">
          {{ busy ? 'Confirming…' : 'Confirm sale' }}
        </button>
      </footer>

      <!-- SALE HISTORY -->
      <section v-if="view === 'history'" class="pane-card" aria-labelledby="history-heading">
        <div class="section-heading">
          <h2 id="history-heading">Cloud sale history</h2>
          <component :is="Btn" v-bind="bp()" class="ghost-btn" :disabled="historyLoading" @click="loadHistory()">Refresh</component>
        </div>
        <p v-if="historyError" role="alert" class="banner banner-error">{{ historyError }}</p>
        <p v-if="historyLoading" role="status" class="muted">Loading sales…</p>
        <p v-if="!historyLoading && !history.length && !historyError" class="muted">No cloud sales yet.</p>
        <div class="history-list">
          <article v-for="sale in history" :key="sale.id" class="history-card">
            <div class="section-heading">
              <h3>{{ sale.receipt_number }}</h3>
              <strong>{{ formatMoney(sale.grand_total_pesewas) }}</strong>
            </div>
            <p class="muted">{{ date(sale.sale_date) }} · {{ sale.customer_name || 'Walk-in' }}</p>
            <div class="history-card-foot">
              <span class="status-pill" :class="`is-${sale.import_status}`">{{ importLabel(sale.import_status) }}</span>
              <component :is="Btn" v-bind="bp()" :disabled="busy" :aria-label="`View receipt ${sale.receipt_number}`" @click="openSale(sale.id)">
                View receipt
              </component>
            </div>
          </article>
        </div>
        <button v-if="history.length >= historyOffset + 20" class="load-more-btn" :disabled="historyLoading" @click="loadHistory(true)">
          Load older sales
        </button>
      </section>

      <!-- RECEIPT -->
      <section v-if="view === 'receipt' && receipt" class="receipt pane-card" aria-labelledby="receipt-heading">
        <div v-if="pharmacy" class="receipt-pharmacy">
          <strong>{{ pharmacy.name }}</strong>
          <span v-if="pharmacy.location">{{ pharmacy.location }}</span>
          <span v-if="pharmacy.phones">Tel: {{ pharmacy.phones }}</span>
        </div>
        <div class="section-heading">
          <div>
            <h2 id="receipt-heading" tabindex="-1">Receipt {{ receipt.receipt_number }}</h2>
            <p class="muted">{{ date(receipt.sale_date) }} · Cashier: {{ receipt.cashier_name }}</p>
          </div>
          <button class="ghost-btn" :disabled="busy" @click="openSale(receipt.id)">Refresh status</button>
        </div>

        <div class="receipt-status-box">
          <span class="status-pill" :class="`is-${receipt.import_status}`">
            {{ importLabel(receipt.import_status) }}
          </span>
          <span v-if="receipt.local_receipt_number" class="muted">Local receipt {{ receipt.local_receipt_number }}</span>
        </div>

        <p v-if="receipt.import_status === 'needs_attention'" class="banner banner-error">
          Local import needs attention. Sale is committed; do not re-sell.
        </p>

        <p class="muted">Customer: <strong>{{ receipt.customer_name || 'Walk-in' }}</strong></p>

        <ul class="receipt-items">
          <li v-for="(item, index) in receipt.items" :key="index">
            <div>
              <strong>{{ item.product_description }}</strong>
              <p v-if="item.selected_quantity != null" class="muted">Selected: {{ item.selected_quantity }} {{ item.unit }}</p>
              <p class="muted">{{ item.quantity }} base units × {{ formatMoney(item.unit_price_pesewas) }} / base unit</p>
              <p v-if="item.batches?.length" class="muted">
                Batches: {{ item.batches.map(batch => `${batch.stockid}: ${batch.sellqty}`).join(', ') }}
              </p>
            </div>
            <strong>{{ formatMoney(item.line_total_pesewas) }}</strong>
          </li>
        </ul>

        <dl class="totals">
          <div><dt>Subtotal</dt><dd>{{ formatMoney(receipt.subtotal_pesewas) }}</dd></div>
          <div><dt>Discount</dt><dd>{{ formatMoney(receipt.discount_pesewas) }}</dd></div>
          <div><dt>Tax (included)</dt><dd>{{ formatMoney(receipt.tax_pesewas) }}</dd></div>
          <div class="totals-grand"><dt>Total</dt><dd><strong>{{ formatMoney(receipt.grand_total_pesewas) }}</strong></dd></div>
          <div><dt>Paid</dt><dd>{{ formatMoney(receipt.amount_paid_pesewas) }}</dd></div>
          <div><dt>Balance due</dt><dd>{{ formatMoney(receipt.balance_due_pesewas) }}</dd></div>
        </dl>

        <dl v-if="receipt.amount_tendered_pesewas != null" class="totals">
          <div><dt>Tendered</dt><dd>{{ formatMoney(receipt.amount_tendered_pesewas) }}</dd></div>
          <div><dt>Change</dt><dd>{{ formatMoney(receipt.change_pesewas ?? 0) }}</dd></div>
        </dl>

        <ul class="receipt-payments">
          <li v-for="(payment, index) in receipt.payments" :key="index">
            {{ methodFor(String(payment.method_id))?.name || `Payment ${payment.method_id}` }}: {{ formatMoney(payment.amount_pesewas) }}
          </li>
        </ul>

        <p class="request-id">Request: {{ receipt.request_id }}</p>
        <div class="receipt-actions">
          <component :is="Btn" v-bind="bp('glass', 'lg')" title="Enter" @click="printReceipt">Print / save receipt</component>
          <component :is="Btn" v-bind="bp('filled', 'lg')" class="primary" title="Esc" @click="startNewSale">Start new sale</component>
        </div>
      </section>
    </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import TillMobileButton from '~/components/till/MobileButton.vue'
import TillMobileCartBar from '~/components/till/MobileCartBar.vue'
import TillMobileQty from '~/components/till/MobileQty.vue'
import TillMobileSaleType from '~/components/till/MobileSaleType.vue'
import TillMobileSheet from '~/components/till/MobileSheet.vue'
import TillMobileTopBar from '~/components/till/MobileTopBar.vue'
import TillMobileViewNav from '~/components/till/MobileViewNav.vue'
import { useTill } from '~/composables/useTill'
import { allocateBatches, baseQuantity, buildCheckout, estimateLine, remainderForLastPayment } from '~/services/till/checkout'
import type { TillProduct } from '~/services/till/tillService'
import { useCompanyStore } from '~/stores/company'
import { errorMessage, formatMoney, moneyInput, type TillCartLine } from '~/utils/till'

definePageMeta({ middleware: ['company-auth'], layout: 'company' })

const {
  draft, catalog, customers, history, receipt, view,
  error, catalogError, customerError, historyError, notice,
  busy, loading, historyLoading, customerLoading, locked, allowed, total,
  query, customerQuery, offset, historyOffset,
  refreshCatalog, searchCustomers, chooseCustomer, loadHistory, openSale,
  checkRequest, checkout, addProduct, addPayment, reset,
} = useTill()

const cartStep = ref<'items' | 'pay' | 'review'>('items')
const hasSearched = ref(false)
const activeLineKey = ref<string | null>(null)
const customerPanelOpen = ref(false)
const discountOpen = ref(false)
const expandedLines = reactive<Record<string, boolean>>({})
const manualBatches = reactive<Record<string, boolean>>({})
let productSearchTimer: ReturnType<typeof setTimeout> | null = null
let customerSearchTimer: ReturnType<typeof setTimeout> | null = null

const saleTypeLabel = computed(() => {
  if (draft.value.paymentType === 3) return 'Credit'
  if (draft.value.paymentType === 4) return 'Insurance'
  return 'Paid'
})

const remainingDue = computed(() => {
  if (total.value === null) return null
  let paid = 0
  for (const p of draft.value.payments) {
    try { paid += moneyInput(p.amount || '0') } catch { return null }
  }
  return Math.max(0, total.value - paid)
})

const activeLine = computed(() =>
  activeLineKey.value ? draft.value.lines.find(l => l.key === activeLineKey.value) || null : null,
)

// Results on screen belong to this search term (search is debounced, scanners are not).
const resultsFor = ref('')
const highlightIndex = ref(0)

const search = async () => {
  if (productSearchTimer) { clearTimeout(productSearchTimer); productSearchTimer = null }
  const term = query.value.trim()
  hasSearched.value = true
  await refreshCatalog(false)
  resultsFor.value = term
  highlightIndex.value = 0
}

// Not v-model: Vue's v-model skips input while a phone keyboard is mid-word (predictive text),
// so results would only appear after a space. Reading every input event keeps search live as you type.
const onQueryInput = (event: Event) => { query.value = (event.target as HTMLInputElement).value }
const onCustomerQueryInput = (event: Event) => { customerQuery.value = (event.target as HTMLInputElement).value }

const clearSearch = () => {
  if (productSearchTimer) { clearTimeout(productSearchTimer); productSearchTimer = null }
  query.value = ''
  hasSearched.value = false
  resultsFor.value = ''
}

// Desktop keeps focus moving for the keyboard and the barcode scanner. On a phone or tablet layout the page never
// raises the on-screen keyboard by itself: the cashier taps the field they want. (Declared with `function` so the
// handlers below can use it before `isMobile` is set up further down.)
function focusField(id: string, selectText = false) {
  if (isMobile.value) return
  const field = document.getElementById(id) as HTMLInputElement | null
  field?.focus()
  if (selectText) field?.select()
}

const focusSearch = async () => {
  await nextTick()
  if (isMobile.value) {
    // "Enter" in a field on a phone means done: put the keyboard away rather than jumping to search.
    const active = document.activeElement as HTMLElement | null
    if (active && active !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) active.blur()
    return
  }
  focusField('till-product-search')
}

const sellable = (product: TillProduct) =>
  Number(product.stock_qty) > 0 && !(product.has_multi_expiry_date && !product.batches?.length)

const moveHighlight = (step: number) => {
  const count = catalog.value?.products.length || 0
  if (!hasSearched.value || !count) return
  highlightIndex.value = (highlightIndex.value + step + count) % count
}

// Enter adds like the RigelOS sales screen: a unique barcode match goes straight in and
// keeps focus on search for the next scan; otherwise the highlighted (first) result is added.
const onSearchEnter = async () => {
  const term = query.value.trim()
  if (!term || locked.value) return
  if (resultsFor.value !== term) await search()
  if (query.value.trim() !== term) return
  const results = catalog.value?.products || []
  const scanned = results.filter(product => product.barcode && String(product.barcode) === term)
  if (scanned.length === 1) {
    if (sellable(scanned[0]!)) selectProduct(scanned[0]!, { keepSearchFocus: true })
    else error.value = `${scanned[0]!.product_description} is out of stock or needs a batch sync.`
    return
  }
  const pick = results[highlightIndex.value] || results[0]
  if (pick && sellable(pick)) selectProduct(pick)
}

const autoAllocateBatches = (line: TillCartLine, force = false) => {
  if (!line.batches.length || (!force && manualBatches[line.key])) return
  if (force) manualBatches[line.key] = false
  allocateBatches(line)
}

const selectProduct = (product: TillProduct, options: { keepSearchFocus?: boolean } = {}) => {
  const existing = draft.value.lines.find(l => String(l.product.id) === String(product.id))
  if (existing) stepQty(existing, 1)
  else addProduct(product)
  const line = existing || draft.value.lines.find(l => String(l.product.id) === String(product.id))
  if (line) {
    autoAllocateBatches(line)
    activeLineKey.value = line.key
  }
  clearSearch()
  if (options.keepSearchFocus) { void focusSearch(); return }
  void nextTick(() => focusField('till-active-qty', true))
}

const creditAllowed = computed(() => !!draft.value.customerId && selectedCustomer.value?.credit_balance_synced === true)
const saleTypes = computed(() => [
  { value: 1, label: 'Paid', key: '', disabled: false, hint: 'Paid sale' },
  { value: 3, label: 'Credit', key: 'Alt+C', disabled: !creditAllowed.value, hint: creditAllowed.value ? 'Credit sale' : 'Choose a customer whose credit balance has synced' },
  { value: 4, label: 'Insurance', key: 'Alt+I', disabled: false, hint: 'Insurance sale' },
])
const setSaleType = (value: number) => {
  if (locked.value) return
  if (value === 3 && !creditAllowed.value) {
    error.value = 'Credit needs a customer whose credit balance has synced from RigelOS.'
    customerPanelOpen.value = true
    return
  }
  if (draft.value.paymentType === value) return
  draft.value.paymentType = value
  // Payments set up for the old sale type do not carry over: a paid sale's automatic cash row
  // would otherwise turn a credit or insurance sale into one paid in full.
  draft.value.payments.splice(0)
  draft.value.cashReceived = ''
  splitting.value = false
  activePaymentAmount.value = ''
  if (cartStep.value === 'pay') {
    addCashPaymentRow()
    refitLastPayment()
  }
}
const toggleSaleType = (value: number) => setSaleType(draft.value.paymentType === value ? 1 : value)

const stepQty = (line: TillCartLine, delta: number) => {
  if (locked.value) return
  const current = Number(line.quantity)
  const next = Number.isFinite(current) ? Math.max(0.000001, Math.round((current + delta) * 1000) / 1000) : 1
  if (delta < 0 && current <= 1) return
  line.quantity = String(next)
  autoAllocateBatches(line)
}

const pickCustomer = (id: string | null) => {
  draft.value.customerId = id
  chooseCustomer()
  customerPanelOpen.value = false
}

const removeLine = (key: string) => {
  const idx = draft.value.lines.findIndex(l => l.key === key)
  if (idx !== -1) draft.value.lines.splice(idx, 1)
  if (activeLineKey.value === key) activeLineKey.value = null
}

const toggleLineDetails = (key: string) => {
  expandedLines[key] = !expandedLines[key]
}

const qtyInCart = (productId: string) => {
  const line = draft.value.lines.find(l => String(l.product.id) === String(productId))
  return line ? line.quantity : ''
}

const activePaymentAmount = ref('')

const activePayment = computed(() =>
  draft.value.payments.length ? draft.value.payments[draft.value.payments.length - 1] : null,
)

const splitPayments = computed(() =>
  draft.value.payments.length > 1
    ? draft.value.payments.slice(0, -1).map((payment, index) => ({ payment, index }))
    : [],
)

const canAddSplit = computed(() => {
  // RigelOS allows at most two payment methods on one sale.
  if (!activePayment.value?.methodId || remainingDue.value === null || draft.value.payments.length >= 2) return false
  return remainingDue.value > 0
})

const syncActivePaymentAmount = () => {
  if (activePayment.value) {
    activePayment.value.amount = activePaymentAmount.value
  }
}

const selectPaymentMethod = (methodId: string) => {
  if (locked.value || usedBySplit(methodId)) return
  const due = total.value ?? 0
  let priorPaid = 0
  for (let i = 0; i < draft.value.payments.length - 1; i++) {
    try { priorPaid += moneyInput(draft.value.payments[i]!.amount || '0') } catch { /* ignore */ }
  }
  const rem = Math.max(0, due - priorPaid)
  // Only a paid sale fills in the total; on credit and insurance the cashier types any upfront part.
  const amt = activePaymentAmount.value.trim() || (draft.value.paymentType === 1 && rem > 0 ? (rem / 100).toFixed(2) : '')
  activePaymentAmount.value = amt

  if (activePayment.value) {
    activePayment.value.methodId = methodId
    activePayment.value.subtypeId = onlySubtypeId(methodId)
    activePayment.value.field1 = ''
    activePayment.value.field2 = ''
    activePayment.value.field3 = ''
    activePayment.value.amount = amt
  } else {
    draft.value.payments.push({
      methodId,
      amount: amt,
      reference: '',
      subtypeId: onlySubtypeId(methodId),
      field1: '',
      field2: '',
      field3: '',
    })
  }
}

// On a paid sale a single payment always carries the whole total, so its amount field stays
// hidden until the cashier splits across two methods. Credit and insurance sales take an
// optional part-payment, so they always show it.
const splitting = ref(false)
const showPayAmount = computed(() => draft.value.paymentType !== 1 || splitting.value || draft.value.payments.length > 1)
const canStartSplit = computed(() =>
  !locked.value && draft.value.payments.length === 1 && !!activePayment.value?.methodId && (total.value ?? 0) > 0,
)

// A paid sale's last row always carries what is still due. On credit and insurance the cashier
// types an optional part-payment: keep it, and only trim it if it now exceeds what is due.
const refitLastPayment = () => {
  const remainder = remainderForLastPayment(draft.value, total.value ?? 0)
  const last = activePayment.value
  if (draft.value.paymentType !== 1) {
    // Blank means no upfront payment, and is never filled in for the cashier.
    const typed = (last ? last.amount : activePaymentAmount.value)?.trim() || ''
    let pesewas: number | null = null
    try { pesewas = typed ? moneyInput(typed) : 0 } catch { /* invalid amounts are flagged at checkout */ }
    const next = pesewas !== null && pesewas > moneyOrZero(remainder) ? remainder : typed
    activePaymentAmount.value = next
    if (last) last.amount = next
    return
  }
  activePaymentAmount.value = remainder
  if (last) last.amount = remainder
}

// Credit and insurance: drop the upfront payment entirely.
const clearUpfrontPayment = () => {
  draft.value.payments.splice(0)
  activePaymentAmount.value = ''
  splitting.value = false
}

const startSplit = () => {
  splitting.value = true
  void nextTick(() => focusField('till-pay-amount', true))
}

const cancelSplit = () => {
  splitting.value = false
  refitLastPayment()
}

// Undoing a split: if the payment left behind has no method yet, it takes the removed one's.
const removeSplit = (index: number) => {
  const [removed] = draft.value.payments.splice(index, 1)
  const left = draft.value.payments
  if (removed && left.length === 1 && !left[0]!.methodId) {
    left[0]!.methodId = removed.methodId
    left[0]!.subtypeId = removed.subtypeId
  }
}

// Removing the other half of a paid split leaves one payment: it covers the whole total again.
watch(() => draft.value.payments.length, (count, previous) => {
  if (count > 1 || previous <= 1) return
  if (draft.value.paymentType === 1) cancelSplit()
  else splitting.value = false
})

const lockCurrentAndSplit = () => {
  if (!activePayment.value || remainingDue.value === null || remainingDue.value <= 0) return
  const nextAmt = (remainingDue.value / 100).toFixed(2)
  activePaymentAmount.value = nextAmt
  draft.value.payments.push({
    methodId: '',
    amount: nextAmt,
    reference: '',
    subtypeId: '',
    field1: '',
    field2: '',
    field3: '',
  })
}

const cashAppliedPesewas = computed(() => {
  let sum = 0
  for (const p of draft.value.payments) {
    if (methodFor(p.methodId)?.is_cash) {
      try { sum += moneyInput(p.amount || '0') } catch { /* ignore */ }
    }
  }
  return sum
})

// Blank cash received means exact cash, so it keeps tracking the cash part if a split or
// the cart changes it.
const tenderedPesewas = computed(() => {
  if (!draft.value.cashReceived?.trim()) return null
  try { return moneyInput(draft.value.cashReceived) } catch { return null }
})

// Change, or how much cash is still short, against the cash part only.
const cashGap = computed(() => {
  if (!draft.value.cashReceived?.trim()) return { amount: 0, short: false, invalid: false }
  if (tenderedPesewas.value === null) return { amount: 0, short: false, invalid: true }
  const gap = tenderedPesewas.value - cashAppliedPesewas.value
  return { amount: Math.abs(gap), short: gap < 0, invalid: false }
})

// While the first half of a split is being typed the cash part is not settled yet.
const showCashBox = computed(() =>
  draft.value.paymentType === 1 && hasCash.value && cashAppliedPesewas.value > 0
  && !(splitting.value && draft.value.payments.length === 1),
)

// In a split, the second method cannot repeat the first one.
const usedBySplit = (methodId: string) =>
  draft.value.payments.length > 1 && draft.value.payments.slice(0, -1).some(payment => payment.methodId === methodId)

// The server only takes sales once RigelOS has sent the Till catalog; synced_at marks that.
const tillNotSetUp = computed(() => !!catalog.value && !catalog.value.synced_at)

// Paid sales start on cash, as in RigelOS.
const addCashPaymentRow = () => {
  const cash = catalog.value?.payment_methods.find(method => method.is_cash)
  if (draft.value.paymentType === 1 && !draft.value.payments.length && cash) {
    draft.value.payments.push({ methodId: String(cash.id), amount: '', reference: '', subtypeId: '', field1: '', field2: '', field3: '' })
  }
}

const goToPay = () => {
  if (tillNotSetUp.value) return
  error.value = ''
  addCashPaymentRow()
  // The cart or discount may have changed since a payment was set up: re-fit the last row.
  refitLastPayment()
  splitting.value = draft.value.payments.length > 1
  cartStep.value = 'pay'
  void nextTick(() => focusField(document.getElementById('till-cash-tendered') ? 'till-cash-tendered' : 'till-pay-amount', true))
}

// The review step shows exactly what will be sent: the same builder checkout uses, so anything
// it would reject is caught on the pay step, before the cashier sees a "final" receipt.
const checkoutPreview = () => {
  if (!catalog.value) throw new Error('The Till catalog has not loaded yet.')
  return buildCheckout(draft.value, catalog.value, 'preview', selectedCustomer.value)
}

const review = computed(() => {
  if (cartStep.value !== 'review' || total.value === null || !catalog.value) return null
  let preview
  try { preview = checkoutPreview() } catch { return null }
  const payments = preview.payments.map(payment => {
    const method = methodFor(payment.method_id)
    const details = (payment.details || {}) as Record<string, string>
    const subtype = details.subtype_id ? subtypeFor(payment.method_id, details.subtype_id) : undefined
    const extra = [
      subtype && subtype.description !== method?.name ? subtype.description : '',
      details.reference, details.field1, details.field2, details.field3,
    ].filter(Boolean).join(' · ')
    return { label: method?.name || 'Payment', detail: extra, amount: payment.amount_pesewas }
  })
  const paid = payments.reduce((sum, payment) => sum + payment.amount, 0)
  const tendered = preview.cash_tendered_pesewas ?? null
  return {
    total: total.value,
    payments,
    balance: Math.max(0, total.value - paid),
    tendered,
    change: tendered === null ? 0 : tendered - cashAppliedPesewas.value,
  }
})

const goToReview = () => {
  if (tillNotSetUp.value || locked.value) return
  try { checkoutPreview() } catch (failure) { error.value = errorMessage(failure); return }
  error.value = ''
  cartStep.value = 'review'
  void nextTick(() => document.getElementById('till-confirm-sale')?.focus())
}

const backToPay = () => {
  if (busy.value) return
  cartStep.value = 'pay'
}

const confirmSale = async () => {
  if (!canConfirm.value || tillNotSetUp.value) return
  await checkout()
}

const unitName = (line: TillCartLine) =>
  line.unitId ? line.product.units?.find(unit => String(unit.id) === line.unitId)?.name || '' : ''
const moneyOrZero = (value: string) => { try { return moneyInput(value) } catch { return 0 } }

const startNewSale = async () => {
  query.value = ''
  hasSearched.value = false
  activeLineKey.value = null
  cartStep.value = 'items'
  view.value = 'sale'
  await nextTick()
  focusField('till-product-search')
}

watch(query, value => {
  if (productSearchTimer) clearTimeout(productSearchTimer)
  const trimmed = value.trim()
  if (trimmed.length < 2) {
    hasSearched.value = false
    return
  }
  productSearchTimer = setTimeout(() => { void search() }, 200)
})

watch(customerQuery, value => {
  if (customerSearchTimer) clearTimeout(customerSearchTimer)
  const trimmed = value.trim()
  if (trimmed.length > 0 && trimmed.length < 2) return
  customerSearchTimer = setTimeout(() => {
    void searchCustomers()
  }, 200)
})

// Keep the last payment row equal to what is still due when the total moves on the pay step.
watch(total, value => {
  if (cartStep.value !== 'pay' || value === null || !activePayment.value) return
  refitLastPayment()
})

watch(() => draft.value.lines.length, count => {
  if (count === 0) cartStep.value = 'items'
})

watch(() => activeLine.value ? `${activeLine.value.quantity}|${activeLine.value.unitId}` : '', () => {
  if (activeLine.value) autoAllocateBatches(activeLine.value)
})

watch(view, async value => {
  if (value !== 'receipt') return
  await nextTick()
  const heading = document.getElementById('receipt-heading')
  heading?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  heading?.focus({ preventScroll: true })
})

// Notices clear after 4s, errors after 8s (longer to read). A new message restarts its timer.
const TOAST_MS = { notice: 4000, error: 8000 } as const
const toastTimers: Partial<Record<keyof typeof TOAST_MS, ReturnType<typeof setTimeout>>> = {}
const holdToast = (kind: keyof typeof TOAST_MS) => {
  if (toastTimers[kind]) clearTimeout(toastTimers[kind])
  toastTimers[kind] = undefined
}
const scheduleToast = (kind: keyof typeof TOAST_MS) => {
  holdToast(kind)
  const target = kind === 'error' ? error : notice
  if (!target.value) return
  toastTimers[kind] = setTimeout(() => { target.value = '' }, TOAST_MS[kind])
}
watch(error, () => scheduleToast('error'))
watch(notice, () => scheduleToast('notice'))

const date = (value?: string | null) => {
  if (!value) return 'Not available'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString('en-GH', { dateStyle: 'medium', timeStyle: 'short' })
}
const shortTime = (value?: string | null) => {
  if (!value) return 'recently'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' })
}
const shortDate = (value?: string | null) => {
  if (!value) return ''
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString('en-GH', { month: 'short', year: 'numeric' })
}
const formatQty = (value: string | number | undefined | null) => {
  const num = Number(value)
  if (!Number.isFinite(num)) return String(value ?? '0')
  return String(Number(num.toFixed(6)))
}
const price = (value: string | number) => { try { return formatMoney(moneyInput(value)) } catch { return 'Price unavailable' } }
const linePrice = (line: TillCartLine) => { try { return formatMoney(estimateLine(line)) } catch (failure) { return errorMessage(failure) } }
const baseUnits = (line: TillCartLine) => { try { return baseQuantity(line) } catch { return 'Invalid' } }
const batchLabel = (line: TillCartLine, stockid: string) => {
  const batch = line.product.batches?.find(entry => String(entry.stockid) === stockid)
  return `Batch ${stockid} · ${formatQty(batch?.quantity)} avail${batch?.expiry ? ` · ${shortDate(batch.expiry)}` : ''}`
}
const batchPromoLabel = (line: TillCartLine, stockid: string) => {
  const batch = line.product.batches?.find(entry => String(entry.stockid) === stockid)
  const val = Number(batch?.promoval || 0)
  if (!val) return ''
  if (batch?.freetype) return batch.sameitem ? `Free promo` : ''
  return batch?.ispercentage ? `-${val}% promo` : `-GH₵${val} promo`
}
const methodFor = (id: string) => catalog.value?.payment_methods.find(method => String(method.id) === id)
const subtypeFor = (methodId: string, subtypeId: string) => methodFor(methodId)?.subtypes?.find(subtype => String(subtype.id) === subtypeId)
// A method with a single option has nothing to choose: it is selected for the cashier.
const onlySubtypeId = (methodId: string) => {
  const subtypes = methodFor(methodId)?.subtypes || []
  return subtypes.length === 1 ? String(subtypes[0]!.id) : ''
}
const hasMethodExtras = (payment: { methodId: string, subtypeId: string }) => {
  const method = methodFor(payment.methodId)
  const subtype = subtypeFor(payment.methodId, payment.subtypeId)
  return (method?.subtypes?.length || 0) > 1 || !!method?.requires_reference
    || !!(subtype?.allowf1 || subtype?.allowf2 || subtype?.allowf3)
}
const selectedCustomer = computed(() => customers.value.find(entry => String(entry.id) === draft.value.customerId))
const walletBalancePesewas = computed(() => selectedCustomer.value?.wallet_balance_pesewas)
const walletBalance = computed(() => walletBalancePesewas.value == null ? 'unavailable — find customer to refresh' : formatMoney(walletBalancePesewas.value))
const hasCash = computed(() => draft.value.payments.some(payment => methodFor(payment.methodId)?.is_cash))
const importLabel = (status: string) => {
  if (status === 'pending') return 'Awaiting local import'
  if (status === 'imported') return 'Imported locally'
  if (status === 'needs_attention') return 'Local import needs attention'
  return 'Import status unavailable'
}
const companyStore = useCompanyStore()
const pharmacy = computed(() => {
  const company = companyStore.currentCompany as (typeof companyStore.currentCompany & { location?: string }) | null
  if (!company?.name) return null
  return {
    name: company.name,
    location: company.location || '',
    phones: [company.tel1, company.tel2].filter(Boolean).join(' / '),
  }
})
const printReceipt = () => window.print()

const canConfirm = computed(() => !busy.value && !locked.value && !!catalog.value && !!draft.value.lines.length && total.value !== null)

// Mobile uses its own light, CSS-only "glass" controls (components/till/Mobile*.vue); desktop keeps its own.
// Same breakpoint as the mobile CSS below. They are imported statically: they are tiny, and an async component would
// flash blank (and shift the layout) the first time the page draws on a phone.
const MOBILE_QUERY = '(max-width: 1023px)'
const mobileQuery = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(MOBILE_QUERY) : null
const isMobile = ref(mobileQuery?.matches ?? false)
const syncMobile = () => { isMobile.value = !!mobileQuery?.matches }
onMounted(() => mobileQuery?.addEventListener('change', syncMobile))
onBeforeUnmount(() => mobileQuery?.removeEventListener('change', syncMobile))
// On a phone the till is a fixed app screen: the document itself never scrolls or bounces.
const lockDocument = (on: boolean) => { if (typeof document !== 'undefined') document.documentElement.classList.toggle('till-app', on) }
onMounted(() => lockDocument(isMobile.value))
watch(isMobile, lockDocument)
onBeforeUnmount(() => lockDocument(false))

// Where the page has a plain button or panel, mobile swaps in a pill button, or a bottom sheet.
// On desktop the same markup renders as a <button> or a <div>, so nothing there changes.
const Btn = computed(() => (isMobile.value ? TillMobileButton : 'button'))
const bp = (variant: 'glass' | 'filled' = 'glass', size: 'sm' | 'md' | 'lg' = 'sm') => (isMobile.value ? { variant, size } : {})
const Sheet = computed(() => (isMobile.value ? TillMobileSheet : 'div'))
const sheetProps = (open: boolean, title: string, close: () => void) => (isMobile.value ? { open, title, onClose: close } : {})

// The top bar's sync button: the same states as the desktop one.
const syncState = computed<'ok' | 'warn' | 'error'>(() => (catalogError.value ? 'error' : tillNotSetUp.value ? 'warn' : 'ok'))
const syncLabel = computed(() =>
  loading.value ? 'Syncing…' : catalogError.value ? 'Sync issue · Retry' : tillNotSetUp.value ? 'Not set up · Retry' : `Synced ${shortTime(catalog.value?.synced_at)}`,
)

const selectView = (next: 'sale' | 'history') => {
  view.value = next
  if (next === 'history') loadHistory()
}

// The mobile cart bar's one button follows the checkout step; the conditions are the desktop buttons' own.
const mobileAction = computed(() => {
  if (draft.value.pending) return { label: 'Check sale status', disabled: busy.value, loading: busy.value, run: checkRequest }
  if (cartStep.value === 'items') {
    return { label: 'Proceed to pay →', disabled: !draft.value.lines.length || total.value === null || tillNotSetUp.value, loading: false, run: goToPay }
  }
  if (cartStep.value === 'pay') {
    return {
      label: 'Review sale →',
      disabled: locked.value || !catalog.value || tillNotSetUp.value || !draft.value.lines.length || total.value === null,
      loading: false,
      run: goToReview,
    }
  }
  return { label: busy.value ? 'Confirming…' : 'Confirm sale', disabled: !canConfirm.value || tillNotSetUp.value, loading: busy.value, run: confirmSale }
})
const typingIn = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null
  return !!target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)
}
// RigelOS sales-screen shortcuts. Uses event.code so Alt+letter works on macOS too.
const onShortcut = (event: KeyboardEvent) => {
  if (!allowed.value || event.defaultPrevented) return
  if (view.value === 'receipt') {
    if (event.key === 'Enter' && !typingIn(event)) { event.preventDefault(); printReceipt() }
    else if (event.key === 'Escape') { event.preventDefault(); void startNewSale() }
    return
  }
  if (view.value !== 'sale') return
  if (event.key === 'F10' || (event.altKey && event.code === 'KeyP')) {
    event.preventDefault()
    if (cartStep.value === 'items') { if (draft.value.lines.length && total.value !== null) goToPay() }
    else if (cartStep.value === 'pay') goToReview()
    else void confirmSale()
    return
  }
  if (event.altKey && event.code === 'KeyC') { event.preventDefault(); toggleSaleType(3); return }
  if (event.altKey && event.code === 'KeyI') { event.preventDefault(); toggleSaleType(4); return }
  if (event.altKey && event.code === 'KeyQ') { event.preventDefault(); cartStep.value = 'items'; void focusSearch(); return }
  if (event.key === 'Escape') {
    if (cartStep.value === 'review') { event.preventDefault(); backToPay() }
    else if (cartStep.value === 'pay') { event.preventDefault(); cartStep.value = 'items'; void focusSearch() }
    else if (activeLineKey.value) { event.preventDefault(); activeLineKey.value = null; void focusSearch() }
  }
}
onMounted(() => {
  window.addEventListener('keydown', onShortcut)
  void focusSearch()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onShortcut)
  holdToast('error')
  holdToast('notice')
})
</script>

<style scoped>
.till-page {
  /* RigelOS palette: one purple (#7851b3), a darker hover, and pale lavenders for selected and hover states. */
  --pos-purple: #7851b3;
  --pos-purple-dark: #5e3d96;
  --pos-purple-soft: #f4f0fa;
  --pos-purple-mid: #e6dcf5;
  --pos-purple-edge: #c2aee1;
  color: #172033;
  max-width: 1320px;
  margin: auto;
  min-width: 0;
  padding-bottom: 1.5rem;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}
h1 { font-size: 1.5rem; font-weight: 750; margin: 0; letter-spacing: -0.02em; color: var(--pos-purple, #7851b3); }
h2 { font-size: 1.125rem; font-weight: 700; margin: 0; }
h3 { font-size: 0.98rem; font-weight: 650; margin: 0; }
h2[tabindex] { scroll-margin-top: 4rem; }
p { margin: 0.35rem 0; }
.muted { color: #64748b; font-size: 0.82rem; }
.inline-error { color: #be123c; font-size: 0.82rem; margin: 0.35rem 0; }

button, input, select {
  min-height: 44px;
  font: inherit;
  border-radius: 12px;
  border: 1px solid #cbd5e1;
  padding: 0.55rem 0.85rem;
  background: #ffffff;
  color: #172033;
  max-width: 100%;
  min-width: 0;
}
button { cursor: pointer; font-weight: 600; transition: background 0.15s ease, border-color 0.15s ease; }
button:hover:not(:disabled) { background: var(--pos-purple-soft); border-color: var(--pos-purple-edge); }
button:disabled { cursor: not-allowed; opacity: 0.5; }
button.primary { background: var(--pos-purple, #7851b3); border-color: var(--pos-purple, #7851b3); color: #ffffff; }
button.primary:disabled { opacity: 1; background: #e2e8f0; border-color: #e2e8f0; color: #94a3b8; }
button.primary:hover:not(:disabled) { background: var(--pos-purple-dark, #5e3d96); border-color: var(--pos-purple-dark, #5e3d96); }
button.ghost-btn { background: #f8fafc; border-color: #e2e8f0; color: #334155; font-size: 0.85rem; padding: 0.4rem 0.75rem; min-height: 38px; }
button.danger-link { background: transparent; border-color: transparent; color: #be123c; padding: 0.35rem 0.5rem; min-height: 36px; font-size: 0.85rem; }
button.danger-link:hover:not(:disabled) { background: #fff1f2; }
:focus-visible { outline: 3px solid var(--pos-purple, #7851b3); outline-offset: 2px; }
input, select { display: block; width: 100%; }
label { display: block; font-size: 0.85rem; font-weight: 600; color: #334155; margin: 0.45rem 0; min-width: 0; }
label input, label select { margin-top: 0.3rem; font-weight: 450; }
fieldset { min-width: 0; }
fieldset:disabled { opacity: 0.7; }

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}
.header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex: 1 1 280px;
  min-width: 0;
}
.brand-lockup { display: flex; align-items: center; gap: 0.6rem; min-width: 0; }
.rigel-logo { height: 28px; width: auto; object-fit: contain; flex-shrink: 0; }
.brand-divider { width: 1px; height: 20px; background: #cbd5e1; flex-shrink: 0; }
.sync-status {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: #15803d;
  background: #ecfdf5;
  border: 1px solid #bbf7d0;
  border-radius: 999px;
  padding: 0.25rem 0.65rem;
  min-height: 32px;
  white-space: nowrap;
}
.sync-status:hover:not(:disabled) { background: #dcfce7; border-color: #86efac; }
.sync-status.is-error { color: #be123c; background: #fff1f2; border-color: #fecdd3; }
.sync-status.is-warn { color: #92400e; background: #fffbeb; border-color: #fde68a; }
.not-set-up p { margin: 0.25rem 0 0; }
.sync-dot { width: 7px; height: 7px; border-radius: 999px; background: currentColor; }

.segmented-nav {
  display: inline-flex;
  background: var(--pos-purple-soft);
  padding: 3px;
  border-radius: 12px;
  gap: 3px;
}
.segmented-nav button {
  border: 0;
  background: transparent;
  min-height: 38px;
  padding: 0.4rem 0.85rem;
  border-radius: 9px;
  font-size: 0.88rem;
  color: #475569;
}
.segmented-nav button[aria-current] {
  background: var(--pos-purple, #7851b3);
  color: #ffffff;
}
.count-badge {
  display: inline-block;
  margin-left: 0.35rem;
  background: rgba(255, 255, 255, 0.22);
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  font-size: 0.75rem;
}

.banner { padding: 0.65rem 0.85rem; border-radius: 12px; margin: 0.6rem 0; overflow-wrap: anywhere; font-size: 0.86rem; }
.banner-dismissible { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.banner-close { border: 0; background: transparent; color: inherit; min-height: 28px; width: 28px; padding: 0; border-radius: 999px; font-size: 1.05rem; flex-shrink: 0; }
.banner-error { background: #fff1f2; color: #9f1239; border: 1px solid #fecdd3; }
.banner-notice { background: #ecfdf5; color: #14532d; border: 1px solid #bbf7d0; }
.banner-warn { background: #fffbeb; color: #78350f; border: 1px solid #fde68a; }
.request-id { font-size: 0.78rem; font-family: ui-monospace, monospace; color: #475569; overflow-wrap: anywhere; }

.pane-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  padding: 1rem;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
  min-width: 0;
}
.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.85rem;
}
.actions { display: flex; gap: 0.5rem; flex-wrap: wrap; align-items: center; }

.search-bar { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.85rem; }
.search-input-wrap { flex: 1; margin: 0; }
.search-input-wrap input { margin: 0; background: #f8fafc; border-color: #e2e8f0; }
.search-submit { flex-shrink: 0; }

.empty-search-state {
  text-align: center;
  padding: 2.25rem 1rem;
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
  border-radius: 14px;
  margin-top: 0.5rem;
}
.empty-icon {
  width: 44px;
  height: 44px;
  margin: 0 auto 0.65rem;
  border-radius: 999px;
  background: #f1f5f9;
  color: var(--pos-purple, #7851b3);
  display: grid;
  place-items: center;
  font-size: 1.35rem;
  font-weight: 700;
}

.search-results { display: flex; flex-direction: column; gap: 0.5rem; }
.result-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 0.85rem;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #ffffff;
}
.result-row.is-unavailable { opacity: 0.6; background: #f8fafc; }
.result-row.is-highlighted { background: var(--pos-purple-soft); box-shadow: inset 3px 0 0 var(--pos-purple, #7851b3); }

.shortcut-hint { margin: 0.5rem 0 0; font-size: 0.75rem; color: #64748b; line-height: 1.9; }
kbd {
  display: inline-block;
  min-width: 1.4em;
  padding: 0 0.3em;
  margin: 0 0.1em;
  border: 1px solid #cbd5e1;
  border-bottom-width: 2px;
  border-radius: 4px;
  background: #ffffff;
  font: 600 0.7rem/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
  color: #334155;
  text-align: center;
}
.sale-type-toggle {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
  padding: 3px;
  margin-bottom: 0.75rem;
  background: var(--pos-purple-soft);
  border-radius: 12px;
}
.sale-type-toggle button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 40px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #475569;
  font-weight: 600;
  font-size: 0.88rem;
}
.sale-type-toggle button.is-active { background: var(--pos-purple, #7851b3); color: #ffffff; }
.sale-type-toggle button.is-active kbd { background: rgba(255, 255, 255, 0.15); border-color: rgba(255, 255, 255, 0.35); color: #ffffff; }
.sale-type-toggle button:disabled { opacity: 0.45; cursor: not-allowed; }
.field-grid.dosage-grid { margin-top: 0.5rem; grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (max-width: 640px) {
  .shortcut-hint { display: none; }
  .sale-type-toggle kbd { display: none; }
}
.result-info { min-width: 0; flex: 1; }
.result-title-row { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
.in-cart-pill {
  font-size: 0.72rem;
  font-weight: 700;
  color: var(--pos-purple, #7851b3);
  background: #f1f5f9;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
}
.add-pill {
  flex-shrink: 0;
  min-height: 38px;
  padding: 0.35rem 0.85rem;
  border-radius: 999px;
  background: #f1f5f9;
  border-color: #e2e8f0;
  color: var(--pos-purple, #7851b3);
  font-size: 0.85rem;
}
.add-pill:hover:not(:disabled) { background: var(--pos-purple, #7851b3); color: #ffffff; border-color: var(--pos-purple, #7851b3); }

.compact-product-card {
  background: #ffffff;
  border: 2px solid var(--pos-purple, #7851b3);
  border-radius: 16px;
  padding: 0.95rem;
  margin-bottom: 0.85rem;
  box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.12);
}
.compact-card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.75rem; }
.icon-close { min-height: 34px; width: 34px; padding: 0; border-radius: 999px; border-color: #e2e8f0; font-size: 1.15rem; line-height: 1; }
.compact-controls { display: flex; gap: 0.65rem; align-items: center; flex-wrap: wrap; }
.stepper { display: inline-flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; background: #f8fafc; }
.stepper button { border: 0; border-radius: 0; min-height: 40px; width: 40px; padding: 0; background: transparent; font-size: 1.1rem; }
.stepper-input { margin: 0; width: 58px; }
.stepper-input input { border: 0; border-radius: 0; text-align: center; min-height: 40px; padding: 0.25rem; margin: 0; font-weight: 700; }
.unit-select { flex: 1; min-width: 130px; margin: 0; }
.unit-select select { margin: 0; min-height: 42px; }
.compact-meta { display: flex; justify-content: space-between; align-items: center; margin-top: 0.65rem; padding-top: 0.55rem; border-top: 1px solid #f1f5f9; font-size: 0.85rem; }
.compact-batches { margin-top: 0.65rem; padding-top: 0.5rem; border-top: 1px solid #f1f5f9; }
.batch-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem; }
.link-btn { border: 0; background: transparent; color: var(--pos-purple, #7851b3); font-size: 0.78rem; padding: 0.2rem 0.4rem; min-height: 28px; }
.promo-tag { font-style: normal; font-size: 0.7rem; font-weight: 700; color: #15803d; background: #ecfdf5; padding: 0.1rem 0.4rem; border-radius: 999px; margin-left: 0.35rem; }
.customer-quick-list { display: flex; flex-direction: column; gap: 0.35rem; margin: 0.5rem 0 0.75rem; max-height: 180px; overflow-y: auto; }
.customer-option { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; text-align: left; padding: 0.5rem 0.75rem; min-height: 40px; border-radius: 10px; border: 1px solid #e2e8f0; background: #ffffff; font-weight: 500; font-size: 0.85rem; }
.customer-option.is-selected { border-color: var(--pos-purple, #7851b3); background: var(--pos-purple-soft); color: var(--pos-purple, #7851b3); font-weight: 650; }
.pay-mode-note { text-align: right; }
.pay-mode-note span { display: block; font-size: 0.75rem; color: #64748b; }
.pay-mode-note strong { font-size: 1rem; color: #172033; }
.field-caption { font-size: 0.78rem; font-weight: 650; color: #475569; margin-bottom: 0.35rem; }
.batch-row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; font-size: 0.8rem; }
.batch-row input { width: 84px; margin: 0; min-height: 36px; }
.compact-card-actions { display: flex; justify-content: space-between; align-items: center; margin-top: 0.85rem; }

.customer-strip {
  border: 0;
  border-bottom: 1px solid #f1f5f9;
  padding: 0 0 0.75rem;
  margin: 0 0 0.75rem;
}
.customer-summary-row { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
.customer-identity { display: flex; flex-direction: column; min-width: 0; }
.customer-label { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; font-weight: 700; }
.customer-drawer { margin-top: 0.75rem; padding-top: 0.75rem; border-top: 1px solid #f1f5f9; }
.inline-warn { color: #b45309; font-size: 0.8rem; margin-top: 0.45rem; }

.flat-section {
  border: 0;
  padding: 0;
  margin: 0 0 0.85rem;
}
.section-caption { font-weight: 700; font-size: 0.88rem; color: #334155; margin-bottom: 0.35rem; }
.pay-summary-hero {
  background: var(--pos-purple-soft);
  border-radius: 12px;
  padding: 0.85rem 1rem;
  margin-bottom: 0.85rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}
.pay-summary-main { display: flex; flex-direction: column; gap: 0.15rem; }
.pay-summary-hero strong { display: block; font-size: 1.35rem; color: var(--pos-purple, #7851b3); }
.chip-btn.is-active { background: var(--pos-purple, #7851b3); border-color: var(--pos-purple, #7851b3); color: #ffffff; }
.pay-summary-right { display: flex; flex-direction: column; align-items: flex-end; gap: 0.25rem; }
.inline-discount-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.75rem; font-size: 0.85rem; font-weight: 600; color: #334155; }
.inline-discount-bar input { width: 120px; margin: 0; text-align: right; }
.amount-top-box { display: flex; align-items: flex-end; gap: 0.5rem; margin-bottom: 0.75rem; }
.amount-top-label { flex: 1; margin: 0; }
.amount-top-label input { font-size: 1.15rem; font-weight: 700; }
.split-btn { flex-shrink: 0; min-height: 44px; }
.method-prompt { margin: 0 0 0.25rem; font-size: 0.85rem; font-weight: 600; color: var(--pos-purple, #7851b3); }
.split-start { display: flex; justify-content: flex-end; margin-bottom: 0.25rem; }
.split-pills { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.65rem; }
.split-pill { display: inline-flex; align-items: center; gap: 0.35rem; background: var(--pos-purple-soft); color: var(--pos-purple, #7851b3); border: 1px solid #e2e8f0; padding: 0.25rem 0.6rem; border-radius: 999px; font-size: 0.8rem; font-weight: 650; }
.split-pill button { border: 0; background: transparent; color: inherit; min-height: 20px; width: 20px; padding: 0; font-size: 1rem; }

.empty-cart-note { text-align: center; color: #64748b; font-size: 0.88rem; padding: 1.5rem 0.5rem; }
.cart-lines { display: flex; flex-direction: column; margin-bottom: 0.85rem; }
.cart-line { border: 0; border-bottom: 1px solid #f1f5f9; padding: 0.75rem 0; margin: 0; background: transparent; }
.cart-line:last-child { border-bottom: 0; }
.cart-line-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.5rem; margin-bottom: 0.5rem; }
.cart-line-title { display: flex; flex-direction: column; min-width: 0; }
.line-total { white-space: nowrap; color: var(--pos-purple, #7851b3); }
.cart-line-side { display: flex; align-items: center; gap: 0.35rem; flex-shrink: 0; }
button.line-remove { display: grid; place-items: center; width: 40px; min-height: 40px; height: 40px; padding: 0; border-radius: 999px; background: transparent; border-color: transparent; color: #be123c; }
button.line-remove:hover:not(:disabled) { background: #fff1f2; }
button.line-remove:focus-visible { outline: 2px solid #be123c; outline-offset: 2px; }
.cart-line-controls { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.line-details-drawer { margin-top: 0.75rem; padding-top: 0.65rem; border-top: 1px solid #f1f5f9; }
.field-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 0.65rem; }
.batch-section { margin: 0.6rem 0; padding: 0.55rem; border: 1px solid #e2e8f0; border-radius: 10px; }

.sub-card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 0.85rem; margin-bottom: 0.85rem; }
.sub-card legend { font-weight: 700; font-size: 0.9rem; padding: 0 0.35rem; }
.chip-btn {
  min-height: 36px;
  padding: 0.3rem 0.75rem;
  border-radius: 999px;
  font-size: 0.82rem;
  background: #f8fafc;
  border-color: #cbd5e1;
}
/* Pay-with methods: one even row of tiles rather than loose pills. */
.method-chips { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 0.5rem; margin: 0.4rem 0 0.75rem; }
.method-chips .chip-btn { min-height: 46px; border-radius: 10px; font-size: 0.9rem; font-weight: 650; }
.subtype-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.chip-sm { min-height: 32px; }
.payment-row { padding: 0.65rem 0; border-bottom: 1px solid #f1f5f9; margin-bottom: 0.5rem; }

/* Method details and cash received share one tidy panel style. */
.method-extras, .pay-field-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 0.65rem;
  align-items: end;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 0.75rem;
  margin: 0 0 0.75rem;
}
.method-extras label, .pay-field-row label { margin: 0; }
.method-extras .subtype-chips { grid-column: 1 / -1; }
.cash-row input { font-size: 1.1rem; font-weight: 700; }
.change-readout { margin: 0; display: flex; flex-direction: column; align-items: flex-end; justify-content: flex-end; min-height: 44px; color: #15803d; }
.change-readout span { font-size: 0.78rem; color: #64748b; }
.change-readout strong { font-size: 1.2rem; }
.change-readout.is-short { color: #b91c1c; }

/* Review step: the receipt-to-be, laid out like the printed receipt. */
.review-receipt { border: 1px dashed #cbd5e1; border-radius: 12px; padding: 1rem; background: #fff; }
.review-title { text-align: center; font-size: 1rem; margin: 0.25rem 0 0.15rem; }
.review-meta { text-align: center; margin: 0 0 0.5rem; font-size: 0.85rem; }
.review-payments { list-style: none; padding: 0.5rem 0 0; margin: 0.5rem 0 0; border-top: 1px solid #e2e8f0; }
.review-payments li { display: flex; justify-content: space-between; gap: 1rem; padding: 0.3rem 0; font-size: 0.92rem; }
.review-payments li.is-balance { color: #9a3412; }
.review-cash { border-top: 1px solid #e2e8f0; margin-top: 0.5rem; padding-top: 0.25rem; }

/* Toasts */
.toast-stack {
  position: fixed;
  right: 1rem;
  bottom: 1rem;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  width: min(380px, calc(100vw - 2rem));
  pointer-events: none;
}
.toast {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
  margin: 0;
  padding: 0.7rem 0.85rem;
  border-radius: 12px;
  font-size: 0.88rem;
  overflow-wrap: anywhere;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.14);
}
.toast-enter-active, .toast-leave-active { transition: opacity 180ms ease-out, transform 180ms ease-out; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(8px); }
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active, .toast-leave-active { transition: opacity 120ms linear; }
  .toast-enter-from, .toast-leave-to { transform: none; }
}

.checkout-bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  background: #ffffff;
  border-top: 1px solid #e2e8f0;
  padding-top: 0.85rem;
  margin-top: 0.5rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  flex-wrap: wrap;
}
.checkout-bar strong { display: block; font-size: 1.25rem; color: var(--pos-purple, #7851b3); }
.result-price { color: var(--pos-purple, #7851b3); font-weight: 700; }

.history-list { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); }
.history-card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 0.85rem; background: #ffffff; }
.history-card-foot { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-top: 0.65rem; }
.status-pill { display: inline-block; font-size: 0.75rem; font-weight: 700; padding: 0.2rem 0.55rem; border-radius: 999px; background: #f1f5f9; color: #475569; }
.status-pill.is-imported { background: #ecfdf5; color: #15803d; }
.status-pill.is-pending { background: #fffbeb; color: #b45309; }
.status-pill.is-needs_attention { background: #fff1f2; color: #be123c; }
.load-more-btn { width: 100%; margin-top: 0.75rem; }

.receipt { max-width: 680px; margin: 0.5rem auto; }
.receipt-status-box { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem; }
.receipt-items { list-style: none; padding: 0; margin: 0.75rem 0; }
.receipt-items li { display: flex; justify-content: space-between; gap: 1rem; border-bottom: 1px solid #e2e8f0; padding: 0.65rem 0; }
.receipt-items li > strong, .totals dd { white-space: nowrap; flex-shrink: 0; }
.totals div { display: flex; justify-content: space-between; gap: 1rem; margin: 0.45rem 0; }
.totals-grand { border-top: 1px solid var(--pos-purple-mid, #e6dcf5); padding-top: 0.5rem; font-size: 1.08rem; }
.totals-grand dd strong { color: var(--pos-purple, #7851b3); }
dd { margin: 0; }
.receipt-payments { list-style: none; padding: 0; margin: 0.65rem 0; font-size: 0.9rem; color: #334155; }
.receipt-actions { display: flex; gap: 0.65rem; flex-wrap: wrap; margin-top: 1rem; }
.receipt-actions button { flex: 1; }

.sale-workspace { max-width: 720px; margin: 0 auto; }
.pos-search-block { margin-bottom: 0.75rem; }
.search-dropdown {
  margin-top: -0.35rem;
  margin-bottom: 0.75rem;
  padding: 0.5rem;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}

/* Phone/tablet only; on desktop the card's own checkout bar is shown. */
.mobile-cart-summary { display: none; }
/* One clear control: the Clear button, not the browser's own × as well. */
#till-product-search::-webkit-search-cancel-button { -webkit-appearance: none; display: none; }

@media (max-width: 1023px) {
  .segmented-nav { width: 100%; }
  .segmented-nav button { flex: 1; }
  .pos-card .checkout-bar { display: none; }
  .mobile-cart-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    position: fixed;
    z-index: 20;
    bottom: 0;
    left: 0;
    right: 0;
    background: #ffffff;
    border-top: 1px solid #cbd5e1;
    box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.08);
    padding: 0.75rem 1rem;
    padding-bottom: calc(0.75rem + env(safe-area-inset-bottom));
  }
  .mobile-cart-summary div { min-width: 0; flex: 1; }
  .mobile-cart-summary span { display: block; font-size: 0.78rem; color: #64748b; }
  .mobile-cart-summary strong { display: block; font-size: 1.15rem; }
  .mobile-cart-summary button { flex-shrink: 0; }
  /* Sit above the fixed summary bar. */
  .toast-stack { bottom: calc(96px + env(safe-area-inset-bottom)); left: 1rem; right: 1rem; width: auto; }
}

/* Phone/tablet: the page as cards on a soft colour, with pill bars, sheets and buttons (components/till/Mobile*.vue).
   Performance rule for everything in here: no `filter` or `backdrop-filter`, and only `transform` / `opacity` animate.
   A blurred or filtered layer is re-drawn on every scroll frame, which is what made the old glass layout crawl. */
@media (max-width: 1023px) {
  /* A fixed app screen on solid white: the header stays put and only .till-body scrolls, and only when it
     has more than fits. Light only, so a dark-mode phone does not recolour form controls. */
  .till-page {
    color-scheme: only light;
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: none;
    padding: 0;
    overflow: hidden;
    background: #ffffff;
  }
  .page-header {
    flex: none;
    margin: 0;
    padding: calc(env(safe-area-inset-top) + 0.75rem) 0.75rem 0.6rem;
    background: #ffffff;
  }
  /* Leaves room on the left for the layout's menu button, which sits on the same row. */
  .mobile-top { flex: 1 1 0; margin-left: 3.25rem; min-width: 0; }
  .till-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    padding: 0.25rem 0.75rem calc(96px + env(safe-area-inset-bottom));
  }
  :global(html.till-app), :global(html.till-app body) { height: 100%; overflow: hidden; overscroll-behavior: none; background: #ffffff; }
  .sale-workspace { max-width: none; }

  /* The workspace stops being one big card; its parts are the cards. */
  .pane-card:not(.receipt) { background: transparent; border: 0; box-shadow: none; padding: 0; }
  .section-heading h2 { font-size: 1.25rem; letter-spacing: -0.01em; }
  .customer-strip { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 0.85rem 0.95rem; margin: 0 0 0.75rem; box-shadow: 0 1px 2px rgba(23, 32, 51, 0.04); }
  .customer-label { text-transform: none; letter-spacing: 0; font-size: 0.75rem; }

  /* Search is a pill (no blur behind it: it sits over the scrolling page). */
  .search-input-wrap input {
    border-radius: 999px;
    min-height: 48px;
    padding-left: 1.15rem;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    box-shadow: 0 1px 2px rgba(23, 32, 51, 0.07), inset 0 0 0 1px rgba(23, 32, 51, 0.05);
  }
  .search-dropdown { margin-top: 0; padding: 0.15rem 0.6rem; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; box-shadow: 0 1px 2px rgba(23, 32, 51, 0.04); }
  .search-results { gap: 0; }
  .result-row { border: 0; border-bottom: 1px solid #e2e8f0; border-radius: 0; padding: 0.7rem 0.1rem; background: transparent; }
  .result-row:last-child { border-bottom: 0; }
  .result-row.is-highlighted { background: transparent; box-shadow: none; }
  .result-row h3 { font-size: 0.9rem; line-height: 1.25; }
  .result-row :deep(.till-btn.till-btn) { flex: none; min-width: 4rem; white-space: nowrap; }
  .in-cart-pill { background: var(--pos-purple-mid); }

  /* Nothing in the sale yet. */
  .empty-state { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 0.25rem; padding: 2rem 1.4rem 1.8rem; margin-top: 0.5rem; border: 1.5px dashed #cbd5e1; border-radius: 26px; background: #ffffff; }
  .empty-state-icon { width: 64px; height: 64px; border-radius: 22px; display: grid; place-items: center; margin-bottom: 0.5rem; color: var(--pos-purple, #7851b3); background: var(--pos-purple-soft); }
  .empty-state h3 { font-size: 1rem; }
  .empty-state p { margin: 0; max-width: 16rem; font-size: 0.82rem; line-height: 1.45; color: #64748b; }

  /* Cart lines are cards. */
  .cart-lines { gap: 0.65rem; margin-top: 0.75rem; }
  .cart-line { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 0.8rem 0.9rem; box-shadow: 0 1px 2px rgba(23, 32, 51, 0.04); }
  .cart-line:last-child { border-bottom: 1px solid #e2e8f0; }
  .cart-line-controls { gap: 0.6rem; }
  .line-details-drawer { border-top-color: #e2e8f0; }

  /* The product card lives in a sheet: the sheet supplies the title, close and surface. */
  .compact-product-card { background: transparent; border: 0; box-shadow: none; padding: 0; margin: 0; }
  .compact-card-head h3, .compact-card-head .icon-close { display: none; }
  .compact-card-head { margin-bottom: 0.5rem; }
  .compact-meta, .compact-batches { border-top-color: rgba(23, 32, 51, 0.1); }
  .customer-drawer { border-top: 0; margin-top: 0; padding-top: 0; }
  .customer-quick-list { max-height: none; }
  .customer-option { background: #ffffff; border-color: rgba(23, 32, 51, 0.1); border-radius: 16px; min-height: 48px; padding: 0.6rem 0.85rem; }
  .customer-option.is-selected { background: var(--pos-purple-soft); border-color: var(--pos-purple, #7851b3); }
  .compact-controls :deep(.till-qty) { flex: none; }

  /* Pay step. */
  .pay-summary-hero { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 0.95rem 1rem; box-shadow: 0 1px 2px rgba(23, 32, 51, 0.04); align-items: flex-end; }
  .pay-summary-hero strong { font-size: 2.1rem; line-height: 1.05; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .link-btn { text-decoration: underline; text-underline-offset: 3px; font-weight: 600; font-size: 0.82rem; }
  .chip-btn { border-radius: 999px; background: #ffffff; border-color: var(--pos-purple-edge); }
  .chip-btn.is-active { background: var(--pos-purple, #7851b3); border-color: var(--pos-purple, #7851b3); color: #ffffff; }
  .method-chips .chip-btn { border-radius: 999px; }
  .method-extras, .pay-field-row { background: #ffffff; border-color: #e2e8f0; border-radius: 20px; }
  /* The typed value stays 16px (smaller makes iOS zoom the page); the hint can be quieter so it fits the box. */
  .pay-field-row input::placeholder, .method-extras input::placeholder { font-size: 0.85rem; }

  .change-readout { flex-direction: row; align-items: baseline; justify-content: space-between; grid-column: 1 / -1; padding: 0.6rem 0.9rem; border-radius: 14px; background: #dcfce7; color: #166534; }
  .change-readout span { color: inherit; font-size: 0.85rem; }
  .change-readout.is-short { background: #fee2e2; color: #991b1b; }
  .inline-discount-bar { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 0.7rem 0.9rem; }
  .split-pill { background: var(--pos-purple-mid); border-color: transparent; }
  button.ghost-btn, button.primary { border-radius: 999px; }
  button.ghost-btn { background: #ffffff; border-color: rgba(23, 32, 51, 0.1); }

  /* Review, history and receipt. */
  .review-receipt, .history-card { border-radius: 22px; border-style: solid; border-color: #e2e8f0; box-shadow: 0 1px 2px rgba(23, 32, 51, 0.04); }
  .history-list { grid-template-columns: 1fr; gap: 0.65rem; }
  .history-card { border-radius: 20px; }
  .receipt.pane-card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 24px; padding: 1.1rem 1rem; box-shadow: 0 1px 2px rgba(23, 32, 51, 0.04); }
  .receipt-actions :deep(.till-btn.till-btn) { flex: 1; }
  .banner { border-radius: 16px; }
  .pending.banner { border-radius: 20px; }

  /* Toasts float above the sheet and the cart bar. */
  .toast-stack { z-index: 100; }
  .toast { border-radius: 18px; }
}

.receipt-pharmacy { display: flex; flex-direction: column; align-items: center; gap: 0.15rem; text-align: center; margin-bottom: 0.75rem; }
.receipt-pharmacy strong { font-size: 1.1rem; }
.receipt-pharmacy span { font-size: 0.85rem; color: #475569; }

@media print {
  :global(.sidebar), :global(.company-layout button), .page-header, .sale-workspace, .receipt-actions, .shortcut-hint, .pending, .banner, .mobile-pane-nav, .mobile-cart-summary { display: none !important; }
  :global(.main-content) { margin: 0 !important; width: 100% !important; height: auto !important; }
  :global(html.till-app), :global(html.till-app body) { height: auto !important; overflow: visible !important; }
  .till-page, .till-body { height: auto !important; overflow: visible !important; padding: 0 !important; }
  .receipt { border: 0; margin: 0; max-width: none; box-shadow: none; }
}
</style>
