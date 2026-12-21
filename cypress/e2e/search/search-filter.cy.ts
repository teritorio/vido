import { mockSSRAPI } from '../../support/mock'
import teritorioReferenceAPIFixture from '../../fixtures/teritorio/references/teritorioReferenceAPIFixture'

const hostnames = {
  'https://dev.appcarto.teritorio.xyz':
    '/content/api.teritorio/geodata/v0.1/dev/tourism/',
  'http://127.0.0.1:3000': '/fixtures/teritorio/references/',
}

/**
 * Mock search API response with a menu_item that has filter_property and filter_value.
 * This simulates a filtered category result like "Pizzas (Restaurants)".
 */
const searchMenuItemWithFilterResponse = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [0, 0] },
      properties: {
        id: 211,
        label: 'Easy hikes (By Foot)',
        icon: 'teritorio teritorio-artwork',
        filter_property: 'route.hiking.difficulty',
        filter_value: 'easy',
      },
    },
  ],
}

describe('search filter URL persistence', () => {
  beforeEach(() => {
    mockSSRAPI(hostnames, teritorioReferenceAPIFixture)
    cy.viewport(1024, 768)
  })

  it('persists filter param in URL when clicking a filtered category from search results', () => {
    // Intercept search API calls
    cy.intercept('GET', '**/search.teritorio.xyz/**type=menu_item**', {
      statusCode: 200,
      body: searchMenuItemWithFilterResponse,
    }).as('searchMenuItems')

    cy.intercept('GET', '**/search.teritorio.xyz/**type=poi**', {
      statusCode: 200,
      body: { type: 'FeatureCollection', features: [] },
    }).as('searchPois')

    cy.intercept('GET', '**/photon.teritorio.xyz/**', {
      statusCode: 200,
      body: { type: 'FeatureCollection', features: [] },
    }).as('searchAddresses')

    // Intercept category POIs fetch
    cy.intercept(
      '/content/api.teritorio/geodata/v0.1/dev/tourism/pois/category/211.geojson?geometry_as=point&short_description=false',
      { body: { type: 'FeatureCollection', features: [] } },
    )

    cy.visit('/')

    // Type in search input to trigger search
    cy.get('[data-testid="search-input"]').type('easy')

    // Wait for search results
    cy.wait('@searchMenuItems')

    // Click on the filtered category result
    // The search result block uses data-item attribute with the category id
    cy.get('[data-item="211"]').click()

    // Verify URL contains the filter parameter
    // The filter format is: f=c<catId>~<propPath>~<value>
    // For category 211 with filter route.hiking.difficulty=easy:
    // f=c211~route.hiking.difficulty~easy
    cy.url().should('include', 'f=c211')
    cy.url().should('include', 'route.hiking.difficulty')
    cy.url().should('include', 'easy')
  })
})
