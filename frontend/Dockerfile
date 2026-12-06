# 1: compilar la app con Vite
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# VITE_API_URL se fija al compilar: es la dirección de la API vista desde el NAVEGADOR
# (no desde el contenedor). Para cambiarla hay que volver a construir la imagen.
ARG VITE_API_URL=http://localhost:8000
ENV VITE_API_URL=$VITE_API_URL

COPY index.html ./
COPY src ./src
RUN npm run build

# 2: servir los archivos estáticos con nginx sin privilegios de root
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080