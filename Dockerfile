FROM node:20-alpine

WORKDIR /app

# Copy dependency files first (better layer caching)
COPY package*.json ./

RUN npm ci --only=production

# Copy source
COPY . .

# Install dev deps needed for tsx
RUN npm install

EXPOSE 3000

# Default command runs the demo
# Override with: docker run arrivia-travel-concierge npm run mcp
CMD ["npm", "run", "demo"]
